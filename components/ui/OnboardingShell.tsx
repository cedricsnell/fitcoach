import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '@/constants/colors';

interface Props {
  step: number;
  totalSteps: number;
  title: string;
  subtitle?: string;
  onNext: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  children: React.ReactNode;
}

export function OnboardingShell({ step, totalSteps, title, subtitle, onNext, nextLabel = 'Continue', nextDisabled, children }: Props) {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        {step > 1 && (
          <TouchableOpacity onPress={() => router.back()} style={styles.back}>
            <Text style={styles.backText}>←</Text>
          </TouchableOpacity>
        )}
        <View style={styles.progress}>
          {Array.from({ length: totalSteps }).map((_, i) => (
            <View key={i} style={[styles.dot, i < step ? styles.dotActive : styles.dotInactive]} />
          ))}
        </View>
        <Text style={styles.stepLabel}>{step}/{totalSteps}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{title}</Text>
        {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
        <View style={styles.body}>{children}</View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity style={[styles.nextButton, nextDisabled && styles.nextDisabled]} onPress={onNext} disabled={nextDisabled}>
          <Text style={[styles.nextText, nextDisabled && styles.nextTextDisabled]}>{nextLabel}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, paddingTop: 8, paddingBottom: 4 },
  back: { marginRight: 16 },
  backText: { color: Colors.primary, fontSize: 22 },
  progress: { flex: 1, flexDirection: 'row', gap: 6 },
  dot: { height: 4, flex: 1, borderRadius: 2 },
  dotActive: { backgroundColor: Colors.primary },
  dotInactive: { backgroundColor: Colors.border },
  stepLabel: { color: Colors.textTertiary, fontSize: 13, marginLeft: 12 },
  content: { padding: 24, paddingTop: 32 },
  title: { fontSize: 26, fontWeight: '800', color: Colors.textPrimary, marginBottom: 8 },
  subtitle: { fontSize: 15, color: Colors.textSecondary, lineHeight: 22, marginBottom: 32 },
  body: { gap: 12 },
  footer: { padding: 24 },
  nextButton: { backgroundColor: Colors.primary, borderRadius: 14, padding: 18, alignItems: 'center' },
  nextDisabled: { backgroundColor: Colors.border },
  nextText: { color: '#000', fontSize: 16, fontWeight: '700' },
  nextTextDisabled: { color: Colors.textTertiary },
});
