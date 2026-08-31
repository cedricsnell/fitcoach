import { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Dimensions, Modal, TextInput, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { format, subDays } from 'date-fns';
import Svg, { Polyline, Circle, Line } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '@/store/authStore';
import { supabase } from '@/lib/supabase';
import {
  loadSkillGoals, createSkillGoal, logMilestone, markAchieved, deleteSkillGoal,
  SKILL_CATEGORY_LABELS, SKILL_CATEGORY_EMOJIS,
} from '@/lib/skillGoals';
import { Colors } from '@/constants/colors';
import { calculateBMI } from '@/constants/nutrition';
import type { BodyMetric, SkillGoal, SkillCategory } from '@/types';

const { width } = Dimensions.get('window');
const CHART_WIDTH = width - 48;
const CHART_HEIGHT = 160;

const SKILL_CATEGORIES: SkillCategory[] = ['rings', 'parallettes', 'ground', 'flexibility', 'striking', 'other'];

interface DailyAdherence { date: string; pct: number; calories: number; target: number }

export default function ProgressScreen() {
  const { session, profile } = useAuthStore();
  const [bodyMetrics, setBodyMetrics] = useState<BodyMetric[]>([]);
  const [adherence, setAdherence] = useState<DailyAdherence[]>([]);
  const [loading, setLoading] = useState(true);

  // Skill goals state
  const [goals, setGoals] = useState<SkillGoal[]>([]);
  const [showAddGoal, setShowAddGoal] = useState(false);
  const [milestoneGoal, setMilestoneGoal] = useState<SkillGoal | null>(null);
  const [milestoneText, setMilestoneText] = useState('');
  const [savingGoal, setSavingGoal] = useState(false);

  // Add goal form state
  const [goalName, setGoalName] = useState('');
  const [goalCategory, setGoalCategory] = useState<SkillCategory>('other');
  const [goalLevel, setGoalLevel] = useState(0);
  const [goalNote, setGoalNote] = useState('');
  const [goalLimiter, setGoalLimiter] = useState('');

  const userId = session?.user?.id;

  useEffect(() => {
    if (!userId) return;
    loadProgress();
    loadGoalsData();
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

  async function loadGoalsData() {
    if (!userId) return;
    try {
      const g = await loadSkillGoals(userId);
      setGoals(g);
    } catch {
      // Silent — skill goals are non-critical
    }
  }

  // ── Skill goal handlers ────────────────────────────────────────────────────

  function resetGoalForm() {
    setGoalName('');
    setGoalCategory('other');
    setGoalLevel(0);
    setGoalNote('');
    setGoalLimiter('');
  }

  async function handleAddGoal() {
    if (!goalName.trim() || !userId) return;
    setSavingGoal(true);
    try {
      const g = await createSkillGoal(userId, {
        name: goalName.trim(),
        category: goalCategory,
        progression_level: goalLevel,
        current_progression_note: goalNote.trim() || 'Starting point',
        limiter_note: goalLimiter.trim() || undefined,
      });
      setGoals((prev) => [g, ...prev]);
      setShowAddGoal(false);
      resetGoalForm();
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setSavingGoal(false);
    }
  }

  async function handleLogMilestone() {
    if (!milestoneGoal || !milestoneText.trim()) return;
    try {
      const updated = await logMilestone(milestoneGoal, milestoneText.trim());
      setGoals((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
      setMilestoneGoal(null);
      setMilestoneText('');
    } catch (e: any) {
      Alert.alert('Error', e.message);
    }
  }

  function handleMarkAchieved(goal: SkillGoal) {
    Alert.alert('Mark as Achieved?', `"${goal.name}" — great work!`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Mark Achieved',
        onPress: async () => {
          await markAchieved(goal.id);
          setGoals((prev) => prev.map((g) => g.id === goal.id ? { ...g, achieved: true, progression_level: 10 } : g));
        },
      },
    ]);
  }

  function handleDeleteGoal(id: string) {
    Alert.alert('Delete Goal?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteSkillGoal(id);
            setGoals((prev) => prev.filter((g) => g.id !== id));
          } catch (e: any) {
            Alert.alert('Error', e.message);
          }
        },
      },
    ]);
  }

  // ── Derived values ─────────────────────────────────────────────────────────

  const latestMetric = bodyMetrics[bodyMetrics.length - 1];
  const firstMetric = bodyMetrics[0];
  const weightChange = latestMetric && firstMetric ? (latestMetric.weight_kg - firstMetric.weight_kg).toFixed(1) : null;
  const bmi = profile ? calculateBMI(profile.weight_kg, profile.height_cm) : null;

  const avgAdherence = adherence.length > 0
    ? Math.round(adherence.reduce((s, d) => s + d.pct, 0) / adherence.length)
    : 0;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>

      {/* ── Add goal modal ───────────────────────────────────────────────────── */}
      <Modal
        visible={showAddGoal}
        transparent
        animationType="slide"
        onRequestClose={() => { setShowAddGoal(false); resetGoalForm(); }}
      >
        <View style={styles.sheetOverlay}>
          <ScrollView style={styles.sheet} contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
            <Text style={styles.sheetTitle}>New Skill Goal</Text>

            <Text style={styles.fieldLabel}>Skill Name</Text>
            <TextInput
              style={styles.fieldInput}
              value={goalName}
              onChangeText={setGoalName}
              placeholder="e.g. Muscle-up, L-sit, Round kick"
              placeholderTextColor={Colors.textTertiary}
              autoFocus
            />

            <Text style={styles.fieldLabel}>Category</Text>
            <View style={styles.categoryChips}>
              {SKILL_CATEGORIES.map((cat) => (
                <TouchableOpacity
                  key={cat}
                  style={[styles.catChip, goalCategory === cat && styles.catChipActive]}
                  onPress={() => setGoalCategory(cat)}
                >
                  <Text style={[styles.catChipText, goalCategory === cat && styles.catChipTextActive]}>
                    {SKILL_CATEGORY_LABELS[cat]}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.fieldLabel}>Starting Level (0–10)</Text>
            <View style={styles.levelPicker}>
              <TouchableOpacity onPress={() => setGoalLevel((l) => Math.max(0, l - 1))}>
                <Ionicons name="remove-circle-outline" size={30} color={Colors.primary} />
              </TouchableOpacity>
              <Text style={styles.levelPickerNum}>{goalLevel}</Text>
              <TouchableOpacity onPress={() => setGoalLevel((l) => Math.min(10, l + 1))}>
                <Ionicons name="add-circle-outline" size={30} color={Colors.primary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.fieldLabel}>Where are you now?</Text>
            <TextInput
              style={[styles.fieldInput, styles.fieldMultiline]}
              value={goalNote}
              onChangeText={setGoalNote}
              placeholder="Describe your current ability or last session..."
              placeholderTextColor={Colors.textTertiary}
              multiline
              numberOfLines={3}
            />

            <Text style={styles.fieldLabel}>Current Limiter (optional)</Text>
            <TextInput
              style={styles.fieldInput}
              value={goalLimiter}
              onChangeText={setGoalLimiter}
              placeholder="e.g. Straight-arm scapular strength"
              placeholderTextColor={Colors.textTertiary}
            />

            <View style={styles.sheetActions}>
              <TouchableOpacity style={styles.sheetCancel} onPress={() => { setShowAddGoal(false); resetGoalForm(); }}>
                <Text style={styles.sheetCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.sheetSave, (!goalName.trim() || savingGoal) && { opacity: 0.5 }]}
                onPress={handleAddGoal}
                disabled={!goalName.trim() || savingGoal}
              >
                {savingGoal
                  ? <ActivityIndicator color="#000" size="small" />
                  : <Text style={styles.sheetSaveText}>Save Goal</Text>
                }
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* ── Milestone modal ──────────────────────────────────────────────────── */}
      <Modal
        visible={milestoneGoal !== null}
        transparent
        animationType="fade"
        onRequestClose={() => { setMilestoneGoal(null); setMilestoneText(''); }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.milestoneCard}>
            <Text style={styles.sheetTitle}>Log Milestone</Text>
            {milestoneGoal && (
              <Text style={styles.milestoneSubtitle}>{milestoneGoal.name}</Text>
            )}
            <TextInput
              style={[styles.fieldInput, styles.fieldMultiline, { marginTop: 12 }]}
              value={milestoneText}
              onChangeText={setMilestoneText}
              placeholder="What did you hit? e.g. First clean muscle-up, 10s L-sit hold"
              placeholderTextColor={Colors.textTertiary}
              multiline
              autoFocus
            />
            <View style={styles.sheetActions}>
              <TouchableOpacity style={styles.sheetCancel} onPress={() => { setMilestoneGoal(null); setMilestoneText(''); }}>
                <Text style={styles.sheetCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.sheetSave, !milestoneText.trim() && { opacity: 0.5 }]}
                onPress={handleLogMilestone}
                disabled={!milestoneText.trim()}
              >
                <Text style={styles.sheetSaveText}>Log it</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Main scroll ──────────────────────────────────────────────────────── */}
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

        {/* ── Skill Goals ──────────────────────────────────────────────────── */}
        <View style={styles.skillSection}>
          <View style={styles.sectionRow}>
            <Text style={styles.sectionTitle}>Skill Goals</Text>
            <TouchableOpacity style={styles.addGoalBtn} onPress={() => setShowAddGoal(true)}>
              <Ionicons name="add" size={16} color={Colors.primary} />
              <Text style={styles.addGoalText}>Add Goal</Text>
            </TouchableOpacity>
          </View>

          {goals.length === 0 ? (
            <View style={styles.emptyGoals}>
              <Text style={styles.emptyGoalsText}>
                Track your calisthenics, Muay Thai, or flexibility milestones here.
              </Text>
            </View>
          ) : (
            goals.map((goal) => (
              <SkillGoalCard
                key={goal.id}
                goal={goal}
                onLogMilestone={() => setMilestoneGoal(goal)}
                onMarkAchieved={() => handleMarkAchieved(goal)}
                onDelete={() => handleDeleteGoal(goal.id)}
              />
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────────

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

function SkillGoalCard({
  goal, onLogMilestone, onMarkAchieved, onDelete,
}: {
  goal: SkillGoal;
  onLogMilestone: () => void;
  onMarkAchieved: () => void;
  onDelete: () => void;
}) {
  const lastMilestone = goal.milestones[goal.milestones.length - 1];

  return (
    <View style={[styles.goalCard, goal.achieved && styles.goalCardAchieved]}>
      {/* Header */}
      <View style={styles.goalHeader}>
        <View style={styles.categoryBadge}>
          <Text style={styles.categoryEmoji}>{SKILL_CATEGORY_EMOJIS[goal.category]}</Text>
          <Text style={styles.categoryLabel}>{SKILL_CATEGORY_LABELS[goal.category]}</Text>
        </View>
        {goal.achieved && (
          <View style={styles.achievedPill}>
            <Text style={styles.achievedPillText}>Achieved</Text>
          </View>
        )}
        <TouchableOpacity onPress={onDelete} hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}>
          <Ionicons name="trash-outline" size={15} color={Colors.textTertiary} />
        </TouchableOpacity>
      </View>

      {/* Name */}
      <Text style={styles.goalName}>{goal.name}</Text>

      {/* Level bar — 10 filled/empty segments */}
      <View style={styles.levelRow}>
        <Text style={styles.levelLabel}>Level</Text>
        <View style={styles.levelSegments}>
          {Array.from({ length: 10 }).map((_, i) => (
            <View
              key={i}
              style={[
                styles.levelSeg,
                i < goal.progression_level && styles.levelSegFilled,
                goal.achieved && i < goal.progression_level && styles.levelSegAchieved,
              ]}
            />
          ))}
        </View>
        <Text style={styles.levelNum}>{goal.progression_level}/10</Text>
      </View>

      {/* Current progression note */}
      {goal.current_progression_note ? (
        <Text style={styles.progressNote}>{goal.current_progression_note}</Text>
      ) : null}

      {/* Limiter */}
      {goal.limiter_note ? (
        <View style={styles.limiterRow}>
          <Ionicons name="alert-circle-outline" size={13} color="#f59e0b" />
          <Text style={styles.limiterText}>Limiter: {goal.limiter_note}</Text>
        </View>
      ) : null}

      {/* Last milestone */}
      {lastMilestone ? (
        <Text style={styles.lastMilestone}>
          Last: {lastMilestone.note} · {format(new Date(lastMilestone.logged_at), 'MMM d')}
        </Text>
      ) : null}

      {/* Actions */}
      {!goal.achieved && (
        <View style={styles.goalActions}>
          <TouchableOpacity style={styles.milestoneBtn} onPress={onLogMilestone}>
            <Ionicons name="flag-outline" size={14} color={Colors.primary} />
            <Text style={styles.milestoneBtnText}>Log Milestone</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.achieveBtn} onPress={onMarkAchieved}>
            <Ionicons name="checkmark-circle-outline" size={14} color="#22c55e" />
            <Text style={[styles.milestoneBtnText, { color: '#22c55e' }]}>Mark Achieved</Text>
          </TouchableOpacity>
        </View>
      )}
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

// ── Styles ─────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  scroll: { padding: 24, gap: 16, paddingBottom: 48 },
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

  // ── Skill Goals section ────────────────────────────────────────────────────
  skillSection: { gap: 12, marginTop: 4 },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: Colors.textPrimary },
  addGoalBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: Colors.primaryDim, borderRadius: 100, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: Colors.primary + '40' },
  addGoalText: { fontSize: 13, color: Colors.primary, fontWeight: '700' },
  emptyGoals: { backgroundColor: Colors.surface, borderRadius: 14, padding: 20, borderWidth: 1, borderColor: Colors.border, alignItems: 'center' },
  emptyGoalsText: { fontSize: 14, color: Colors.textTertiary, textAlign: 'center', lineHeight: 21 },

  // Goal card
  goalCard: { backgroundColor: Colors.surface, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: Colors.border, gap: 10 },
  goalCardAchieved: { borderColor: '#22c55e40', backgroundColor: Colors.surface },
  goalHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  categoryBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: Colors.primaryDim, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderColor: Colors.primary + '30' },
  categoryEmoji: { fontSize: 12, color: Colors.primary, fontWeight: '800' },
  categoryLabel: { fontSize: 11, color: Colors.primary, fontWeight: '700' },
  achievedPill: { backgroundColor: '#22c55e18', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderColor: '#22c55e40', marginLeft: 'auto' as any, marginRight: 8 },
  achievedPillText: { fontSize: 11, color: '#22c55e', fontWeight: '700' },
  goalName: { fontSize: 16, fontWeight: '800', color: Colors.textPrimary },
  levelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  levelLabel: { fontSize: 11, color: Colors.textTertiary, width: 34 },
  levelSegments: { flexDirection: 'row', gap: 3, flex: 1 },
  levelSeg: { flex: 1, height: 6, borderRadius: 3, backgroundColor: Colors.border },
  levelSegFilled: { backgroundColor: Colors.primary },
  levelSegAchieved: { backgroundColor: '#22c55e' },
  levelNum: { fontSize: 12, color: Colors.textSecondary, fontWeight: '700', width: 36, textAlign: 'right' },
  progressNote: { fontSize: 13, color: Colors.textSecondary, lineHeight: 18 },
  limiterRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 5 },
  limiterText: { flex: 1, fontSize: 12, color: '#f59e0b', lineHeight: 17 },
  lastMilestone: { fontSize: 12, color: Colors.textTertiary, fontStyle: 'italic', lineHeight: 17 },
  goalActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  milestoneBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: Colors.primaryDim, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7, borderWidth: 1, borderColor: Colors.primary + '30' },
  achieveBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#22c55e12', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7, borderWidth: 1, borderColor: '#22c55e30' },
  milestoneBtnText: { fontSize: 13, color: Colors.primary, fontWeight: '600' },

  // ── Add goal modal / bottom sheet ─────────────────────────────────────────
  sheetOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: Colors.surfaceElevated, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: '90%' },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: Colors.textPrimary, marginBottom: 16 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6, marginTop: 12 },
  fieldInput: { backgroundColor: Colors.surface, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: Colors.textPrimary, borderWidth: 1, borderColor: Colors.border },
  fieldMultiline: { minHeight: 72, textAlignVertical: 'top' },
  categoryChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 100, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  catChipActive: { backgroundColor: Colors.primaryDim, borderColor: Colors.primary },
  catChipText: { fontSize: 13, color: Colors.textSecondary, fontWeight: '500' },
  catChipTextActive: { color: Colors.primary, fontWeight: '700' },
  levelPicker: { flexDirection: 'row', alignItems: 'center', gap: 20, paddingVertical: 8 },
  levelPickerNum: { fontSize: 32, fontWeight: '800', color: Colors.textPrimary, minWidth: 40, textAlign: 'center' },
  sheetActions: { flexDirection: 'row', gap: 10, marginTop: 20 },
  sheetCancel: { flex: 1, borderWidth: 1, borderColor: Colors.border, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  sheetCancelText: { fontSize: 15, color: Colors.textSecondary, fontWeight: '600' },
  sheetSave: { flex: 2, backgroundColor: Colors.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  sheetSaveText: { fontSize: 15, color: '#000', fontWeight: '800' },

  // ── Milestone modal ────────────────────────────────────────────────────────
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  milestoneCard: { width: '100%', backgroundColor: Colors.surfaceElevated, borderRadius: 20, padding: 24, gap: 4, borderWidth: 1, borderColor: Colors.border },
  milestoneSubtitle: { fontSize: 14, color: Colors.textSecondary, marginBottom: 4 },
});
