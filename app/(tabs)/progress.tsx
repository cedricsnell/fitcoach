import { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { format, subDays } from 'date-fns';
import Svg, { Polyline, Circle, Line, Text as SvgText } from 'react-native-svg';
import { useAuthStore } from '@/store/authStore';
import { supabase } from '@/lib/supabase';
import { Colors } from '@/constants/colors';
import { calculateBMI } from '@/constants/nutrition';
import type { BodyMetric } from '@/types';

const { width } = Dimensions.get('window');
const CHART_WIDTH = width - 48;
const CHART_HEIGHT = 160;

interface DailyAdherence { date: string; pct: number; calories: number; target: number }

export default function ProgressScreen() {
  const { session, profile } = useAuthStore();
  const [bodyMetrics, setBodyMetrics] = useState<BodyMetric[]>([]);
  const [adherence, setAdherence] = useState<DailyAdherence[]>([]);
  const [loading, setLoading] = useState(true);

  const userId = session?.user?.id;

  useEffect(() => {
    if (!userId) return;
    loadProgress();
  }, [userId]);

  async function loadProgress() {
    const thirtyDaysAgo = format(subDays(new Date(), 30), 'yyyy-MM-dd');

    const [metricsRes, plansRes] = await Promise.all([
      supabase.from('body_metrics').select('*').eq('user_id', userId).gte('recorded_at', thirtyDaysAgo).order('recorded_at', { ascending: true }),
      supabase.from('meal_plans').select('date, actual_calories, target_calories').eq('user_id', userId).gte('date', thirtyDaysAgo).order('date', { ascending: true }),
    ]);

    if (metricsRes.data) setBodyMetrics(metricsRes.data as BodyMetric[]);
    if (plansRes.data) {
      setAdherence(plansRes.data.map((p: any) => ({
        date: p.date,
        pct: p.target_calories > 0 ? Math.round((p.actual_calories / p.target_calories) * 100) : 0,
        calories: p.actual_calories,
        target: p.target_calories,
      })));
    }
    setLoading(false);
  }

  const latestMetric = bodyMetrics[bodyMetrics.length - 1];
  const firstMetric = bodyMetrics[0];
  const weightChange = latestMetric && firstMetric ? (latestMetric.weight_kg - firstMetric.weight_kg).toFixed(1) : null;
  const bmi = profile ? calculateBMI(profile.weight_kg, profile.height_cm) : null;

  const avgAdherence = adherence.length > 0
    ? Math.round(adherence.reduce((s, d) => s + d.pct, 0) / adherence.length)
    : 0;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>Progress</Text>
        <Text style={styles.subtitle}>Last 30 days</Text>

        {/* Stats row */}
        <View style={styles.statsRow}>
          <StatCard label="Current Weight" value={`${profile?.weight_kg ?? '--'}`} unit="kg" />
          <StatCard label="BMI" value={`${bmi ?? '--'}`} />
          <StatCard label="Avg Adherence" value={`${avgAdherence}`} unit="%" color={avgAdherence >= 80 ? Colors.primary : avgAdherence >= 60 ? Colors.warning : Colors.error} />
        </View>

        {weightChange !== null && (
          <View style={[styles.changeCard, { borderColor: parseFloat(weightChange) <= 0 ? Colors.primary + '40' : Colors.warning + '40' }]}>
            <Text style={styles.changeLabel}>Weight change (30 days)</Text>
            <Text style={[styles.changeValue, { color: parseFloat(weightChange) <= 0 ? Colors.primary : Colors.warning }]}>
              {parseFloat(weightChange) > 0 ? '+' : ''}{weightChange} kg
            </Text>
          </View>
        )}

        {/* Weight chart */}
        {bodyMetrics.length >= 2 && (
          <View style={styles.chartCard}>
            <Text style={styles.chartTitle}>Weight Trend</Text>
            <WeightChart data={bodyMetrics} />
          </View>
        )}

        {/* Adherence chart */}
        {adherence.length >= 2 && (
          <View style={styles.chartCard}>
            <Text style={styles.chartTitle}>Calorie Adherence</Text>
            <AdherenceChart data={adherence} />
          </View>
        )}

        {/* Body fat */}
        {latestMetric?.body_fat_pct && (
          <View style={styles.bfCard}>
            <Text style={styles.bfTitle}>Body Composition</Text>
            <View style={styles.bfRow}>
              <BFStat label="Body Fat" value={`${latestMetric.body_fat_pct}%`} />
              {latestMetric.muscle_mass_kg && <BFStat label="Muscle Mass" value={`${latestMetric.muscle_mass_kg}kg`} />}
            </View>
          </View>
        )}

        {(loading || (bodyMetrics.length === 0 && adherence.length === 0)) && (
          <Text style={styles.empty}>
            {loading ? 'Loading your progress...' : 'No progress data yet. Keep logging your meals and body metrics!'}
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function StatCard({ label, value, unit, color }: { label: string; value: string; unit?: string; color?: string }) {
  return (
    <View style={styles.statCard}>
      <Text style={[styles.statValue, color ? { color } : {}]}>{value}<Text style={styles.statUnit}>{unit}</Text></Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function BFStat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <Text style={styles.bfValue}>{value}</Text>
      <Text style={styles.bfLabel}>{label}</Text>
    </View>
  );
}

function WeightChart({ data }: { data: BodyMetric[] }) {
  const weights = data.map((d) => d.weight_kg);
  const min = Math.min(...weights) - 0.5;
  const max = Math.max(...weights) + 0.5;
  const points = data.map((d, i) => {
    const x = (i / (data.length - 1)) * (CHART_WIDTH - 40) + 20;
    const y = CHART_HEIGHT - 20 - ((d.weight_kg - min) / (max - min)) * (CHART_HEIGHT - 40);
    return `${x},${y}`;
  }).join(' ');

  return (
    <Svg width={CHART_WIDTH} height={CHART_HEIGHT}>
      <Polyline points={points} fill="none" stroke={Colors.primary} strokeWidth={2} />
      {data.map((d, i) => {
        const x = (i / (data.length - 1)) * (CHART_WIDTH - 40) + 20;
        const y = CHART_HEIGHT - 20 - ((d.weight_kg - min) / (max - min)) * (CHART_HEIGHT - 40);
        return <Circle key={i} cx={x} cy={y} r={3} fill={Colors.primary} />;
      })}
    </Svg>
  );
}

function AdherenceChart({ data }: { data: DailyAdherence[] }) {
  return (
    <Svg width={CHART_WIDTH} height={CHART_HEIGHT}>
      {data.map((d, i) => {
        const barWidth = (CHART_WIDTH - 40) / data.length - 2;
        const x = (i / data.length) * (CHART_WIDTH - 40) + 20;
        const barH = Math.min(d.pct / 100, 1.2) * (CHART_HEIGHT - 40);
        const y = CHART_HEIGHT - 20 - barH;
        const color = d.pct >= 90 ? Colors.primary : d.pct >= 70 ? Colors.warning : Colors.error;
        return <Line key={i} x1={x} y1={CHART_HEIGHT - 20} x2={x} y2={y} stroke={color} strokeWidth={Math.max(2, barWidth)} strokeLinecap="round" />;
      })}
    </Svg>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  scroll: { padding: 24, gap: 16, paddingBottom: 32 },
  title: { fontSize: 26, fontWeight: '800', color: Colors.textPrimary },
  subtitle: { fontSize: 14, color: Colors.textSecondary, marginTop: 2 },
  statsRow: { flexDirection: 'row', gap: 10 },
  statCard: { flex: 1, backgroundColor: Colors.surface, borderRadius: 14, padding: 14, alignItems: 'center', borderWidth: 1, borderColor: Colors.border },
  statValue: { fontSize: 22, fontWeight: '800', color: Colors.textPrimary },
  statUnit: { fontSize: 13, fontWeight: '400' },
  statLabel: { fontSize: 11, color: Colors.textTertiary, marginTop: 2, textAlign: 'center' },
  changeCard: { backgroundColor: Colors.surface, borderRadius: 14, padding: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1 },
  changeLabel: { fontSize: 14, color: Colors.textSecondary },
  changeValue: { fontSize: 20, fontWeight: '800' },
  chartCard: { backgroundColor: Colors.surface, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: Colors.border, gap: 12 },
  chartTitle: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  bfCard: { backgroundColor: Colors.surface, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: Colors.border, gap: 12 },
  bfTitle: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  bfRow: { flexDirection: 'row', justifyContent: 'space-around' },
  bfValue: { fontSize: 24, fontWeight: '800', color: Colors.primary, textAlign: 'center' },
  bfLabel: { fontSize: 12, color: Colors.textTertiary, marginTop: 2 },
  empty: { textAlign: 'center', color: Colors.textTertiary, fontSize: 14, padding: 32, lineHeight: 22 },
});
