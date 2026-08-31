import { useEffect, useState, useCallback } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, RefreshControl, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { format } from 'date-fns';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '@/store/authStore';
import { useNutritionStore } from '@/store/nutritionStore';
import { MacroRing } from '@/components/MacroRing';
import { MacroBar } from '@/components/MacroBar';
import { MealCard } from '@/components/MealCard';
import { Colors } from '@/constants/colors';
import { calculateMacroTargets } from '@/constants/nutrition';
import { generateMealPlan, getTodayPlan, adjustPlanForSignals } from '@/lib/mealplanner';
import { savePlanTemplate } from '@/lib/planTemplates';
import { fetchOuraSleepData, fetchOuraActivityData, isOuraConnected } from '@/lib/oura';
import { fetchHealthKitDailySignals, fetchHealthKitSleep } from '@/lib/healthkit';
import { supabase } from '@/lib/supabase';

export default function TodayScreen() {
  const { session, profile } = useAuthStore();
  const { todayPlan, actuals, overages, setTodayPlan, loadTodayLog } = useNutritionStore();
  const [refreshing, setRefreshing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [healthSignals, setHealthSignals] = useState<any>(null);

  const today = format(new Date(), 'yyyy-MM-dd');
  const userId = session?.user?.id;

  const loadData = useCallback(async () => {
    if (!userId || !profile) return;

    // Load or generate today's plan
    let plan = await getTodayPlan(userId, today);
    if (!plan) {
      setGenerating(true);
      const targets = calculateMacroTargets(profile);
      plan = await generateMealPlan(profile, targets, today);
      // Persist to DB
      const { data } = await supabase.from('meal_plans').insert({
        user_id: userId,
        date: today,
        target_calories: targets.calories,
        target_protein_g: targets.protein_g,
        target_carbs_g: targets.carbs_g,
        target_fat_g: targets.fat_g,
        target_fiber_g: targets.fiber_g,
        meals: plan.meals,
      }).select().single();
      if (data) plan = { ...plan, id: data.id };
      setGenerating(false);
    }

    if (plan) setTodayPlan(plan);
    await loadTodayLog(userId);

    // Load health signals
    await loadHealthSignals();
  }, [userId, profile, today]);

  async function loadHealthSignals() {
    if (!userId) return;
    let signals: any = {};

    const ouraConnected = await isOuraConnected();
    if (ouraConnected) {
      const [sleep, activity] = await Promise.all([
        fetchOuraSleepData(today),
        fetchOuraActivityData(today),
      ]);
      signals = { ...signals, ...sleep, ...activity };
    } else {
      const [hkSignals, hkSleep] = await Promise.all([
        fetchHealthKitDailySignals(today),
        fetchHealthKitSleep(today),
      ]);
      if (hkSignals) signals = { ...signals, ...hkSignals };
      if (hkSleep) signals = { ...signals, ...hkSleep };
    }

    // Check DB for manual signals
    const { data } = await supabase
      .from('health_signals')
      .select('*')
      .eq('user_id', userId)
      .eq('date', today)
      .maybeSingle();

    if (data) signals = { ...signals, ...data };
    setHealthSignals(signals);
  }

  useEffect(() => { loadData(); }, [loadData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, [loadData]);

  async function handleSaveTemplate() {
    if (!todayPlan || !userId) return;
    Alert.prompt(
      'Save as Template',
      'Name this meal plan so you can reuse it later.',
      async (name) => {
        if (!name?.trim()) return;
        try {
          await savePlanTemplate(userId, todayPlan, name.trim());
          Alert.alert('Saved', `"${name.trim()}" added to My Templates.`);
        } catch {
          Alert.alert('Error', 'Could not save the template. Please try again.');
        }
      },
      'plain-text',
      '',
    );
  }

  async function handleMarkComplete(mealId: string) {
    if (!todayPlan) return;
    const updated = {
      ...todayPlan,
      meals: todayPlan.meals.map((m) => m.id === mealId ? { ...m, is_completed: !m.is_completed } : m),
    };
    setTodayPlan(updated);
    await supabase.from('meal_plans').update({ meals: updated.meals }).eq('id', todayPlan.id);
  }

  if (!profile) return null;
  const targets = todayPlan?.targets ?? calculateMacroTargets(profile);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Good {getTimeOfDay()}, {profile.name.split(' ')[0]}</Text>
            <Text style={styles.date}>{format(new Date(), 'EEEE, MMMM d')}</Text>
          </View>
          <TouchableOpacity onPress={() => router.push('/(tabs)/profile')}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{profile.name.charAt(0).toUpperCase()}</Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Overage alerts */}
        {overages.length > 0 && (
          <TouchableOpacity style={styles.alertBanner} onPress={() => router.push('/(tabs)/coach')}>
            <Ionicons name="warning" size={16} color={Colors.warning} />
            <Text style={styles.alertText}>
              {overages.join(', ')} over target · Tap to ask your coach to adjust
            </Text>
          </TouchableOpacity>
        )}

        {/* Health signals banner */}
        {healthSignals?.sleep_hours && healthSignals.sleep_hours < 6 && (
          <View style={[styles.alertBanner, styles.sleepBanner]}>
            <Ionicons name="moon" size={16} color={Colors.info} />
            <Text style={styles.alertText}>Short sleep detected ({healthSignals.sleep_hours}h) — plan adjusted</Text>
          </View>
        )}

        {/* Calorie ring + macro bars */}
        <View style={styles.summaryCard}>
          <MacroRing
            calories={actuals.calories}
            targetCalories={targets.calories}
            size={140}
          />
          <View style={styles.macroBars}>
            <MacroBar label="Protein" current={actuals.protein_g} target={targets.protein_g} color={Colors.protein} />
            <MacroBar label="Carbs" current={actuals.carbs_g} target={targets.carbs_g} color={Colors.carbs} />
            <MacroBar label="Fat" current={actuals.fat_g} target={targets.fat_g} color={Colors.fat} />
            <MacroBar label="Fiber" current={actuals.fiber_g} target={targets.fiber_g} color={Colors.fiber} />
            {(actuals.alcohol_g ?? 0) > 0 && (
              <MacroBar label="Alcohol" current={actuals.alcohol_g ?? 0} target={14 * 2} color={Colors.alcohol} />
            )}
          </View>
        </View>

        {/* Health signals mini bar */}
        {healthSignals && (
          <View style={styles.signalsRow}>
            {healthSignals.sleep_hours && (
              <View style={styles.signal}>
                <Text style={styles.signalEmoji}>😴</Text>
                <Text style={styles.signalValue}>{healthSignals.sleep_hours}h</Text>
              </View>
            )}
            {healthSignals.steps && (
              <View style={styles.signal}>
                <Text style={styles.signalEmoji}>👟</Text>
                <Text style={styles.signalValue}>{healthSignals.steps.toLocaleString()}</Text>
              </View>
            )}
            {healthSignals.resting_heart_rate && (
              <View style={styles.signal}>
                <Text style={styles.signalEmoji}>❤️</Text>
                <Text style={styles.signalValue}>{healthSignals.resting_heart_rate} bpm</Text>
              </View>
            )}
            {healthSignals.hrv && (
              <View style={styles.signal}>
                <Text style={styles.signalEmoji}>📊</Text>
                <Text style={styles.signalValue}>HRV {healthSignals.hrv}</Text>
              </View>
            )}
          </View>
        )}

        {/* Today's meal plan */}
        <View style={styles.section}>
          <View style={styles.sectionRow}>
            <Text style={styles.sectionTitle}>Today's Meal Plan</Text>
            {todayPlan?.meals?.length ? (
              <TouchableOpacity style={styles.saveTemplateButton} onPress={handleSaveTemplate}>
                <Ionicons name="bookmark-outline" size={14} color={Colors.primary} />
                <Text style={styles.saveTemplateText}>Save Template</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          {generating && <Text style={styles.generating}>✨ Generating your personalized plan...</Text>}
          {todayPlan?.meals.map((meal) => (
            <MealCard
              key={meal.id}
              meal={meal}
              onComplete={handleMarkComplete}
              onLogFood={(slot) => router.push({ pathname: '/(tabs)/log', params: { slot } })}
            />
          ))}
          {!generating && !todayPlan?.meals.length && (
            <TouchableOpacity style={styles.generateButton} onPress={loadData}>
              <Text style={styles.generateButtonText}>Generate Today's Plan</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Coach quick prompts */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.quickScroll}>
            {[
              { label: '🍽️ Restaurant tonight', key: 'restaurant' },
              { label: '✈️ Traveling', key: 'travel' },
              { label: '🤒 Feeling sick', key: 'sick' },
              { label: '💪 Post workout', key: 'workout' },
              { label: '🍺 Drank last night', key: 'hangover' },
            ].map((action) => (
              <TouchableOpacity
                key={action.key}
                style={styles.quickChip}
                onPress={() => router.push({ pathname: '/(tabs)/coach', params: { prompt: action.key } })}
              >
                <Text style={styles.quickChipText}>{action.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function getTimeOfDay(): string {
  const h = new Date().getHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  scroll: { padding: 20, gap: 16, paddingBottom: 32 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  greeting: { fontSize: 24, fontWeight: '800', color: Colors.textPrimary },
  date: { fontSize: 14, color: Colors.textSecondary, marginTop: 2 },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: Colors.primaryDim, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: Colors.primary },
  avatarText: { color: Colors.primary, fontWeight: '800', fontSize: 16 },
  alertBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: Colors.warningDim, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: Colors.warning + '40' },
  sleepBanner: { backgroundColor: Colors.infoDim, borderColor: Colors.info + '40' },
  alertText: { flex: 1, fontSize: 13, color: Colors.textPrimary, lineHeight: 18 },
  summaryCard: { flexDirection: 'row', backgroundColor: Colors.surface, borderRadius: 20, padding: 20, gap: 20, borderWidth: 1, borderColor: Colors.border, alignItems: 'center' },
  macroBars: { flex: 1, gap: 12 },
  signalsRow: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  signal: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: Colors.surface, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: Colors.border },
  signalEmoji: { fontSize: 14 },
  signalValue: { fontSize: 13, color: Colors.textPrimary, fontWeight: '600' },
  section: { gap: 12 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: Colors.textPrimary },
  saveTemplateButton: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 100, borderWidth: 1, borderColor: Colors.primary, backgroundColor: Colors.primaryDim },
  saveTemplateText: { fontSize: 12, color: Colors.primary, fontWeight: '700' },
  generating: { fontSize: 14, color: Colors.primary, textAlign: 'center', paddingVertical: 20 },
  generateButton: { backgroundColor: Colors.primary, borderRadius: 12, padding: 16, alignItems: 'center' },
  generateButtonText: { color: '#000', fontWeight: '700', fontSize: 15 },
  quickScroll: { marginHorizontal: -20, paddingLeft: 20 },
  quickChip: { backgroundColor: Colors.surface, borderRadius: 100, paddingHorizontal: 16, paddingVertical: 10, marginRight: 10, borderWidth: 1, borderColor: Colors.border },
  quickChipText: { fontSize: 14, color: Colors.textPrimary, fontWeight: '500' },
});
