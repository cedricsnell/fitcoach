import { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { OnboardingShell } from '@/components/ui/OnboardingShell';
import { useAuthStore } from '@/store/authStore';
import { Colors } from '@/constants/colors';
import type { ActivityLevel, FitnessGoal } from '@/types';

const GOALS: { value: FitnessGoal; label: string; description: string; emoji: string }[] = [
  { value: 'lose_fat', label: 'Lose Fat', description: '500 kcal deficit · preserve muscle', emoji: '🔥' },
  { value: 'maintain', label: 'Maintain', description: 'Stay at current weight', emoji: '⚖️' },
  { value: 'build_muscle', label: 'Build Muscle', description: '300 kcal surplus · high protein', emoji: '💪' },
  { value: 'recomp', label: 'Recomposition', description: 'Lose fat and build muscle simultaneously', emoji: '⚡' },
];

const ACTIVITY_LEVELS: { value: ActivityLevel; label: string; description: string }[] = [
  { value: 'sedentary', label: 'Sedentary', description: 'Desk job, little to no exercise' },
  { value: 'light', label: 'Lightly Active', description: '1–3 workouts/week' },
  { value: 'moderate', label: 'Moderately Active', description: '3–5 workouts/week' },
  { value: 'active', label: 'Very Active', description: '6–7 workouts/week' },
  { value: 'very_active', label: 'Athlete', description: '2× daily training or physical job' },
];

export default function Step3Goals() {
  const { profile, updateProfile } = useAuthStore();
  const [goal, setGoal] = useState<FitnessGoal>(profile?.goal ?? 'lose_fat');
  const [activity, setActivity] = useState<ActivityLevel>(profile?.activity_level ?? 'moderate');

  async function handleNext() {
    await updateProfile({ goal, activity_level: activity });
    router.push('/(auth)/onboarding/step4-diet');
  }

  return (
    <OnboardingShell step={3} totalSteps={5} title="Your goal" subtitle="We'll set your calorie and macro targets accordingly." onNext={handleNext}>
      <View style={styles.section}>
        {GOALS.map((g) => (
          <View key={g.value} style={[styles.card, goal === g.value && styles.cardSelected]} >
            <Text style={styles.cardEmoji}>{g.emoji}</Text>
            <View style={styles.cardText}>
              <Text style={[styles.cardTitle, goal === g.value && styles.cardTitleSelected]}>{g.label}</Text>
              <Text style={styles.cardDesc}>{g.description}</Text>
            </View>
            <View style={[styles.radio, goal === g.value && styles.radioSelected]}
              onStartShouldSetResponder={() => { setGoal(g.value); return true; }}
            >
              {goal === g.value && <View style={styles.radioDot} />}
            </View>
          </View>
        ))}
      </View>

      <Text style={styles.sectionTitle}>Activity Level</Text>
      <View style={styles.section}>
        {ACTIVITY_LEVELS.map((a) => (
          <View key={a.value} style={[styles.card, activity === a.value && styles.cardSelected]}>
            <View style={styles.cardText}>
              <Text style={[styles.cardTitle, activity === a.value && styles.cardTitleSelected]}>{a.label}</Text>
              <Text style={styles.cardDesc}>{a.description}</Text>
            </View>
            <View style={[styles.radio, activity === a.value && styles.radioSelected]}
              onStartShouldSetResponder={() => { setActivity(a.value); return true; }}
            >
              {activity === a.value && <View style={styles.radioDot} />}
            </View>
          </View>
        ))}
      </View>
    </OnboardingShell>
  );
}

const styles = StyleSheet.create({
  sectionTitle: { fontSize: 14, color: Colors.textSecondary, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 16, marginBottom: 8 },
  section: { gap: 8 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1.5,
    borderColor: Colors.border,
    gap: 12,
  },
  cardSelected: { borderColor: Colors.primary, backgroundColor: Colors.primaryDim },
  cardEmoji: { fontSize: 24 },
  cardText: { flex: 1 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  cardTitleSelected: { color: Colors.primary },
  cardDesc: { fontSize: 13, color: Colors.textTertiary, marginTop: 2 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: Colors.primary },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.primary },
});
