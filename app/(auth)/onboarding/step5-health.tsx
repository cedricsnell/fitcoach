import { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Linking } from 'react-native';
import { router } from 'expo-router';
import { Platform } from 'react-native';
import { OnboardingShell } from '@/components/ui/OnboardingShell';
import { useAuthStore } from '@/store/authStore';
import { requestHealthKitPermissions } from '@/lib/healthkit';
import { isOuraConnected, getOuraAuthUrl } from '@/lib/oura';
import { Colors } from '@/constants/colors';

type Status = 'idle' | 'connecting' | 'connected' | 'skipped';

interface IntegrationStatus {
  healthkit: Status;
  oura: Status;
  googlefit: Status;
}

export default function Step5Health() {
  const { updateProfile } = useAuthStore();
  const [status, setStatus] = useState<IntegrationStatus>({ healthkit: 'idle', oura: 'idle', googlefit: 'idle' });

  async function connectHealthKit() {
    setStatus((s) => ({ ...s, healthkit: 'connecting' }));
    const granted = await requestHealthKitPermissions();
    setStatus((s) => ({ ...s, healthkit: granted ? 'connected' : 'skipped' }));
  }

  async function connectOura() {
    const already = await isOuraConnected();
    if (already) return setStatus((s) => ({ ...s, oura: 'connected' }));

    const clientId = process.env.EXPO_PUBLIC_OURA_CLIENT_ID;
    if (!clientId) return setStatus((s) => ({ ...s, oura: 'skipped' }));

    setStatus((s) => ({ ...s, oura: 'connecting' }));
    const url = getOuraAuthUrl(clientId, 'fitcoach://oura-callback');
    await Linking.openURL(url);
  }

  async function handleFinish() {
    // Step 5 no longer marks onboarding complete — step 6 (Blueprint) does.
    router.push('/(auth)/onboarding/step6-blueprint');
  }

  const integrations = [
    {
      key: 'healthkit' as const,
      name: 'Apple Health',
      description: 'Steps, sleep, heart rate, weight',
      emoji: '❤️',
      available: Platform.OS === 'ios',
      onConnect: connectHealthKit,
    },
    {
      key: 'oura' as const,
      name: 'Oura Ring',
      description: 'Sleep quality, HRV, readiness score',
      emoji: '💍',
      available: true,
      onConnect: connectOura,
    },
    {
      key: 'googlefit' as const,
      name: 'Google Fit',
      description: 'Steps, active calories, workouts',
      emoji: '🏃',
      available: Platform.OS === 'android',
      onConnect: () => setStatus((s) => ({ ...s, googlefit: 'connected' })),
    },
  ].filter((i) => i.available);

  return (
    <OnboardingShell step={5} totalSteps={6} title="Connect your devices" subtitle="Optional — FitCoach gets smarter with more data." onNext={handleFinish} nextLabel="Next: Your Blueprint">
      <Text style={styles.hint}>
        Your plan automatically adjusts when you sleep poorly, get sick, or hit the gym. Connect now or skip — you can always add later.
      </Text>

      {integrations.map((integration) => {
        const s = status[integration.key];
        return (
          <View key={integration.key} style={styles.card}>
            <Text style={styles.cardEmoji}>{integration.emoji}</Text>
            <View style={styles.cardText}>
              <Text style={styles.cardTitle}>{integration.name}</Text>
              <Text style={styles.cardDesc}>{integration.description}</Text>
            </View>
            {s === 'connected' ? (
              <View style={styles.connectedBadge}>
                <Text style={styles.connectedText}>✓ Connected</Text>
              </View>
            ) : (
              <TouchableOpacity style={styles.connectButton} onPress={integration.onConnect} disabled={s === 'connecting'}>
                {s === 'connecting' ? (
                  <ActivityIndicator color={Colors.primary} size="small" />
                ) : (
                  <Text style={styles.connectText}>Connect</Text>
                )}
              </TouchableOpacity>
            )}
          </View>
        );
      })}

      <View style={styles.renphoCard}>
        <Text style={styles.renphoTitle}>📊 Renpho Scale</Text>
        <Text style={styles.renphoDesc}>
          Renpho doesn't have a public API. After setup, you can import your data via CSV export from the Renpho app (Settings → Export Data).
        </Text>
      </View>
    </OnboardingShell>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: 14, color: Colors.textSecondary, lineHeight: 21, marginBottom: 8 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 12,
  },
  cardEmoji: { fontSize: 28 },
  cardText: { flex: 1 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  cardDesc: { fontSize: 13, color: Colors.textTertiary, marginTop: 2 },
  connectButton: {
    backgroundColor: Colors.primaryDim,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: Colors.primary,
    minWidth: 80,
    alignItems: 'center',
  },
  connectText: { color: Colors.primary, fontSize: 13, fontWeight: '700' },
  connectedBadge: { backgroundColor: Colors.primaryDim, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  connectedText: { color: Colors.primary, fontSize: 13, fontWeight: '700' },
  renphoCard: {
    backgroundColor: Colors.surfaceElevated,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: 4,
  },
  renphoTitle: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary, marginBottom: 6 },
  renphoDesc: { fontSize: 13, color: Colors.textTertiary, lineHeight: 20 },
});
