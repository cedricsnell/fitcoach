import { useState } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { OnboardingShell } from '@/components/ui/OnboardingShell';
import { OptionPill } from '@/components/ui/OptionPill';
import { useAuthStore } from '@/store/authStore';
import { Colors } from '@/constants/colors';
import type { Gender } from '@/types';

export default function Step1Basics() {
  const { profile, updateProfile } = useAuthStore();
  const [name, setName] = useState(profile?.name ?? '');
  const [age, setAge] = useState(String(profile?.age ?? ''));
  const [gender, setGender] = useState<Gender>(profile?.gender ?? 'other');

  async function handleNext() {
    await updateProfile({ name: name.trim(), age: parseInt(age), gender });
    router.push('/(auth)/onboarding/step2-body');
  }

  const valid = name.trim().length > 0 && parseInt(age) >= 13 && parseInt(age) <= 100;

  return (
    <OnboardingShell step={1} totalSteps={6} title="Let's get to know you" subtitle="This helps us build your personalized plan." onNext={handleNext} nextDisabled={!valid}>
      <View style={styles.field}>
        <Text style={styles.label}>Your first name</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="First name"
          placeholderTextColor={Colors.textTertiary}
          autoCapitalize="words"
        />
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>Age</Text>
        <TextInput
          style={[styles.input, styles.inputShort]}
          value={age}
          onChangeText={setAge}
          placeholder="25"
          placeholderTextColor={Colors.textTertiary}
          keyboardType="number-pad"
          maxLength={3}
        />
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>Sex</Text>
        <View style={styles.pills}>
          {(['male', 'female', 'other'] as Gender[]).map((g) => (
            <OptionPill key={g} label={g.charAt(0).toUpperCase() + g.slice(1)} selected={gender === g} onPress={() => setGender(g)} />
          ))}
        </View>
      </View>
    </OnboardingShell>
  );
}

const styles = StyleSheet.create({
  field: { gap: 8, marginBottom: 12 },
  label: { fontSize: 14, color: Colors.textSecondary, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  input: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: Colors.textPrimary,
  },
  inputShort: { width: 100 },
  pills: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
});
