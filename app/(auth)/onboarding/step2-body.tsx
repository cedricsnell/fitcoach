import { useState } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { OnboardingShell } from '@/components/ui/OnboardingShell';
import { useAuthStore } from '@/store/authStore';
import { Colors } from '@/constants/colors';
import { calculateBMI, calculateBMR, getBMICategory } from '@/constants/nutrition';

export default function Step2Body() {
  const { profile, updateProfile } = useAuthStore();
  const [heightCm, setHeightCm] = useState(String(profile?.height_cm ?? ''));
  const [weightKg, setWeightKg] = useState(String(profile?.weight_kg ?? ''));
  const [bodyFat, setBodyFat] = useState(String(profile?.body_fat_pct ?? ''));

  const h = parseFloat(heightCm);
  const w = parseFloat(weightKg);
  const bf = parseFloat(bodyFat);

  const bmi = h > 0 && w > 0 ? calculateBMI(w, h) : null;
  const valid = h >= 100 && h <= 250 && w >= 30 && w <= 300;

  async function handleNext() {
    await updateProfile({
      height_cm: h,
      weight_kg: w,
      body_fat_pct: bf > 0 ? bf : undefined,
    });
    router.push('/(auth)/onboarding/step3-goals');
  }

  return (
    <OnboardingShell step={2} totalSteps={6} title="Your body stats" subtitle="Used to calculate your calorie targets using Mifflin-St Jeor." onNext={handleNext} nextDisabled={!valid}>
      <View style={styles.row}>
        <View style={[styles.field, { flex: 1 }]}>
          <Text style={styles.label}>Height (cm)</Text>
          <TextInput style={styles.input} value={heightCm} onChangeText={setHeightCm} placeholder="175" placeholderTextColor={Colors.textTertiary} keyboardType="decimal-pad" />
        </View>
        <View style={[styles.field, { flex: 1 }]}>
          <Text style={styles.label}>Weight (kg)</Text>
          <TextInput style={styles.input} value={weightKg} onChangeText={setWeightKg} placeholder="75" placeholderTextColor={Colors.textTertiary} keyboardType="decimal-pad" />
        </View>
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>Body Fat % <Text style={styles.optional}>(optional)</Text></Text>
        <TextInput style={[styles.input, styles.inputShort]} value={bodyFat} onChangeText={setBodyFat} placeholder="20" placeholderTextColor={Colors.textTertiary} keyboardType="decimal-pad" />
        <Text style={styles.hint}>If unknown, we'll estimate from your BMI. Renpho / smart scale data works great here.</Text>
      </View>

      {bmi && (
        <View style={styles.bmiCard}>
          <Text style={styles.bmiLabel}>Your BMI</Text>
          <Text style={styles.bmiValue}>{bmi}</Text>
          <Text style={styles.bmiCategory}>{getBMICategory(bmi)}</Text>
        </View>
      )}
    </OnboardingShell>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  field: { gap: 8, marginBottom: 12 },
  label: { fontSize: 14, color: Colors.textSecondary, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  optional: { color: Colors.textTertiary, fontWeight: '400', textTransform: 'none' },
  input: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: Colors.textPrimary,
  },
  inputShort: { width: 120 },
  hint: { fontSize: 12, color: Colors.textTertiary, lineHeight: 18 },
  bmiCard: {
    backgroundColor: Colors.surfaceElevated,
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: 8,
  },
  bmiLabel: { fontSize: 12, color: Colors.textTertiary, textTransform: 'uppercase', letterSpacing: 0.5 },
  bmiValue: { fontSize: 40, fontWeight: '800', color: Colors.primary, marginVertical: 4 },
  bmiCategory: { fontSize: 14, color: Colors.textSecondary },
});
