import { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { OnboardingShell } from '@/components/ui/OnboardingShell';
import { OptionPill } from '@/components/ui/OptionPill';
import { useAuthStore } from '@/store/authStore';
import { Colors } from '@/constants/colors';
import type { DietType } from '@/types';

const DIETS: { value: DietType; label: string; emoji: string }[] = [
  { value: 'standard', label: 'Standard', emoji: '🍽️' },
  { value: 'vegetarian', label: 'Vegetarian', emoji: '🥗' },
  { value: 'vegan', label: 'Vegan', emoji: '🌱' },
  { value: 'keto', label: 'Keto', emoji: '🥑' },
  { value: 'paleo', label: 'Paleo', emoji: '🦴' },
  { value: 'mediterranean', label: 'Mediterranean', emoji: '🫒' },
];

const RESTRICTIONS = ['Gluten-free', 'Dairy-free', 'Nut-free', 'Soy-free', 'Egg-free', 'Shellfish-free', 'Halal', 'Kosher'];

const MEALS_OPTIONS = [3, 4, 5, 6];

export default function Step4Diet() {
  const { profile, updateProfile } = useAuthStore();
  const [dietType, setDietType] = useState<DietType>(profile?.diet_type ?? 'standard');
  const [restrictions, setRestrictions] = useState<string[]>(profile?.dietary_restrictions ?? []);
  const [mealsPerDay, setMealsPerDay] = useState(profile?.meals_per_day ?? 3);

  function toggleRestriction(r: string) {
    setRestrictions((prev) => prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]);
  }

  async function handleNext() {
    await updateProfile({ diet_type: dietType, dietary_restrictions: restrictions, meals_per_day: mealsPerDay });
    router.push('/(auth)/onboarding/step5-health');
  }

  return (
    <OnboardingShell step={4} totalSteps={5} title="Dietary preferences" subtitle="Your meal plan will be built around these." onNext={handleNext}>
      <Text style={styles.sectionLabel}>Diet style</Text>
      <View style={styles.grid}>
        {DIETS.map((d) => (
          <View key={d.value} style={[styles.dietCard, dietType === d.value && styles.dietCardSelected]}
            onStartShouldSetResponder={() => { setDietType(d.value); return true; }}>
            <Text style={styles.dietEmoji}>{d.emoji}</Text>
            <Text style={[styles.dietLabel, dietType === d.value && styles.dietLabelSelected]}>{d.label}</Text>
          </View>
        ))}
      </View>

      <Text style={styles.sectionLabel}>Meals per day</Text>
      <View style={styles.pills}>
        {MEALS_OPTIONS.map((n) => (
          <OptionPill key={n} label={`${n} meals`} selected={mealsPerDay === n} onPress={() => setMealsPerDay(n)} />
        ))}
      </View>

      <Text style={styles.sectionLabel}>Restrictions / Allergies</Text>
      <View style={styles.pills}>
        {RESTRICTIONS.map((r) => (
          <OptionPill key={r} label={r} selected={restrictions.includes(r)} onPress={() => toggleRestriction(r)} />
        ))}
      </View>
    </OnboardingShell>
  );
}

const styles = StyleSheet.create({
  sectionLabel: { fontSize: 14, color: Colors.textSecondary, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10, marginTop: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  dietCard: {
    width: '30%',
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: Colors.border,
    gap: 6,
  },
  dietCardSelected: { borderColor: Colors.primary, backgroundColor: Colors.primaryDim },
  dietEmoji: { fontSize: 26 },
  dietLabel: { fontSize: 12, color: Colors.textSecondary, fontWeight: '600' },
  dietLabelSelected: { color: Colors.primary },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
