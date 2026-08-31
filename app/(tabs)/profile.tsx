import { useState, useEffect } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Alert, Switch, Platform, Share } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '@/store/authStore';
import { isOuraConnected, disconnectOura } from '@/lib/oura';
import { parseRenphoCSV, renphoToBodyMetric } from '@/lib/renpho';
import { loadPlanTemplates, deletePlanTemplate, generateGroceryList, groceryListToText } from '@/lib/planTemplates';
import type { PlanTemplate } from '@/lib/planTemplates';
import { supabase } from '@/lib/supabase';
import { Colors } from '@/constants/colors';
import { calculateMacroTargets, calculateTDEE } from '@/constants/nutrition';

export default function ProfileScreen() {
  const { profile, signOut, session } = useAuthStore();
  const [ouraConnected, setOuraConnected] = useState(false);
  const [templates, setTemplates] = useState<PlanTemplate[]>([]);
  const userId = session?.user?.id;

  useEffect(() => { isOuraConnected().then(setOuraConnected); }, []);
  useEffect(() => {
    if (userId) loadPlanTemplates(userId).then(setTemplates).catch(() => {});
  }, [userId]);

  const macros = profile ? calculateMacroTargets(profile) : null;
  const tdee = profile ? calculateTDEE(profile) : null;

  async function handleImportRenpho() {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: 'text/csv' });
      if (result.canceled || !result.assets?.[0]) return;

      const response = await fetch(result.assets[0].uri);
      const csv = await response.text();
      const data = parseRenphoCSV(csv);

      if (data.length === 0) return Alert.alert('No Data', 'Could not parse the CSV file.');

      const metrics = data.map((d) => renphoToBodyMetric(d, userId!));
      const { error } = await supabase.from('body_metrics').upsert(metrics);

      if (error) throw error;
      Alert.alert('Imported', `${metrics.length} Renpho measurements imported.`);
    } catch (err: any) {
      Alert.alert('Import Failed', err.message);
    }
  }

  async function handleDisconnectOura() {
    Alert.alert('Disconnect Oura?', 'Your sleep and activity data will no longer sync automatically.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Disconnect',
        style: 'destructive',
        onPress: async () => { await disconnectOura(); setOuraConnected(false); },
      },
    ]);
  }

  async function handleShareGroceryList(template: PlanTemplate) {
    try {
      const list = generateGroceryList(template);
      const text = groceryListToText(list);
      await Share.share({ message: text, title: `Grocery list — ${template.name}` });
    } catch {
      Alert.alert('Error', 'Could not generate the grocery list.');
    }
  }

  async function handleDeleteTemplate(template: PlanTemplate) {
    Alert.alert('Delete Template', `Delete "${template.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deletePlanTemplate(template.id);
          setTemplates((prev) => prev.filter((t) => t.id !== template.id));
        },
      },
    ]);
  }

  async function handleSignOut() {
    Alert.alert('Sign Out', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: signOut },
    ]);
  }

  if (!profile) return null;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Profile header */}
        <View style={styles.profileHeader}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{profile.name.charAt(0).toUpperCase()}</Text>
          </View>
          <Text style={styles.name}>{profile.name}</Text>
          <Text style={styles.email}>{profile.email}</Text>
          <View style={[styles.subscriptionBadge, profile.subscription_status === 'active' && styles.subscriptionActive]}>
            <Text style={styles.subscriptionText}>
              {profile.subscription_status === 'active' ? '✓ Pro · $19.99/mo' :
               profile.subscription_status === 'trialing' ? '⏳ Free Trial' : 'Free Plan'}
            </Text>
          </View>
        </View>

        {/* Macro targets */}
        {macros && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Daily Targets</Text>
            <View style={styles.macroGrid}>
              <MacroTarget label="Calories" value={`${macros.calories}`} unit="kcal" color={Colors.primary} />
              <MacroTarget label="Protein" value={`${macros.protein_g}`} unit="g" color={Colors.protein} />
              <MacroTarget label="Carbs" value={`${macros.carbs_g}`} unit="g" color={Colors.carbs} />
              <MacroTarget label="Fat" value={`${macros.fat_g}`} unit="g" color={Colors.fat} />
              <MacroTarget label="Fiber" value={`${macros.fiber_g}`} unit="g" color={Colors.fiber} />
              <MacroTarget label="TDEE" value={`${tdee}`} unit="kcal" color={Colors.textSecondary} />
            </View>
            <TouchableOpacity style={styles.editButton} onPress={() => router.push('/(auth)/onboarding/step3-goals')}>
              <Text style={styles.editButtonText}>Edit Goals & Activity</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Body stats */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Body Stats</Text>
          <View style={styles.statsGrid}>
            <StatItem label="Weight" value={`${profile.weight_kg} kg`} />
            <StatItem label="Height" value={`${profile.height_cm} cm`} />
            <StatItem label="Age" value={`${profile.age} yrs`} />
            {profile.body_fat_pct && <StatItem label="Body Fat" value={`${profile.body_fat_pct}%`} />}
          </View>
          <TouchableOpacity style={styles.editButton} onPress={() => router.push('/(auth)/onboarding/step2-body')}>
            <Text style={styles.editButtonText}>Update Body Stats</Text>
          </TouchableOpacity>
        </View>

        {/* Integrations */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Connected Devices</Text>

          <IntegrationRow
            emoji="💍"
            name="Oura Ring"
            connected={ouraConnected}
            onPress={ouraConnected ? handleDisconnectOura : () => router.push('/(auth)/onboarding/step5-health')}
            actionLabel={ouraConnected ? 'Disconnect' : 'Connect'}
          />

          {Platform.OS === 'ios' && (
            <IntegrationRow
              emoji="❤️"
              name="Apple Health"
              connected={false}
              onPress={() => router.push('/(auth)/onboarding/step5-health')}
              actionLabel="Connect"
            />
          )}

          <TouchableOpacity style={styles.integrationRow} onPress={handleImportRenpho}>
            <Text style={styles.integrationEmoji}>📊</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.integrationName}>Renpho Scale</Text>
              <Text style={styles.integrationDesc}>Import via CSV export</Text>
            </View>
            <Text style={styles.integrationAction}>Import CSV</Text>
          </TouchableOpacity>
        </View>

        {/* My Templates */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>My Templates</Text>
          {templates.length === 0 ? (
            <View style={styles.emptyTemplates}>
              <Text style={styles.emptyTemplatesText}>
                No templates saved yet. After your plan generates, tap "Save Template" on the Today tab.
              </Text>
            </View>
          ) : (
            templates.map((t) => (
              <View key={t.id} style={styles.templateRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.templateName}>{t.name}</Text>
                  <Text style={styles.templateMeta}>
                    {t.tag ? `${t.tag} · ` : ''}{t.meal_count} meals · {t.targets.calories} kcal/day
                  </Text>
                </View>
                <TouchableOpacity style={styles.templateAction} onPress={() => handleShareGroceryList(t)}>
                  <Ionicons name="list-outline" size={16} color={Colors.primary} />
                  <Text style={styles.templateActionText}>Grocery</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleDeleteTemplate(t)} style={styles.deleteButton}>
                  <Ionicons name="trash-outline" size={16} color={Colors.error} />
                </TouchableOpacity>
              </View>
            ))
          )}
        </View>

        {/* Subscription */}
        {profile.subscription_status !== 'active' && (
          <View style={styles.upgradeCard}>
            <Text style={styles.upgradeTitle}>Upgrade to Pro</Text>
            <Text style={styles.upgradeDesc}>
              Unlimited AI coach messages, automatic plan adjustments, and full health device sync. $19.99/month.
            </Text>
            <TouchableOpacity style={styles.upgradeButton}>
              <Text style={styles.upgradeButtonText}>Start Free Trial</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Sign out */}
        <TouchableOpacity style={styles.signOutButton} onPress={handleSignOut}>
          <Ionicons name="log-out-outline" size={18} color={Colors.error} />
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

function MacroTarget({ label, value, unit, color }: { label: string; value: string; unit: string; color: string }) {
  return (
    <View style={styles.macroTarget}>
      <Text style={[styles.macroValue, { color }]}>{value}<Text style={styles.macroUnit}>{unit}</Text></Text>
      <Text style={styles.macroLabel}>{label}</Text>
    </View>
  );
}

function StatItem({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.statItem}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function IntegrationRow({ emoji, name, connected, onPress, actionLabel }: { emoji: string; name: string; connected: boolean; onPress: () => void; actionLabel: string }) {
  return (
    <TouchableOpacity style={styles.integrationRow} onPress={onPress}>
      <Text style={styles.integrationEmoji}>{emoji}</Text>
      <View style={{ flex: 1 }}>
        <Text style={styles.integrationName}>{name}</Text>
        <Text style={[styles.integrationStatus, connected && styles.integrationConnected]}>
          {connected ? '● Connected' : '○ Not connected'}
        </Text>
      </View>
      <Text style={[styles.integrationAction, connected && styles.integrationActionDestructive]}>{actionLabel}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  scroll: { padding: 24, gap: 20, paddingBottom: 40 },
  profileHeader: { alignItems: 'center', gap: 8 },
  avatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: Colors.primaryDim, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: Colors.primary },
  avatarText: { color: Colors.primary, fontWeight: '800', fontSize: 28 },
  name: { fontSize: 22, fontWeight: '800', color: Colors.textPrimary },
  email: { fontSize: 14, color: Colors.textSecondary },
  subscriptionBadge: { backgroundColor: Colors.surface, borderRadius: 100, paddingHorizontal: 14, paddingVertical: 6, borderWidth: 1, borderColor: Colors.border },
  subscriptionActive: { borderColor: Colors.primary, backgroundColor: Colors.primaryDim },
  subscriptionText: { fontSize: 13, color: Colors.textPrimary, fontWeight: '600' },
  section: { gap: 12 },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: Colors.textPrimary },
  macroGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  macroTarget: { backgroundColor: Colors.surface, borderRadius: 12, padding: 14, alignItems: 'center', width: '30%', borderWidth: 1, borderColor: Colors.border },
  macroValue: { fontSize: 18, fontWeight: '800' },
  macroUnit: { fontSize: 12, fontWeight: '400' },
  macroLabel: { fontSize: 11, color: Colors.textTertiary, marginTop: 2 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statItem: { backgroundColor: Colors.surface, borderRadius: 12, padding: 14, flex: 1, minWidth: '40%', borderWidth: 1, borderColor: Colors.border },
  statValue: { fontSize: 18, fontWeight: '800', color: Colors.textPrimary },
  statLabel: { fontSize: 12, color: Colors.textTertiary, marginTop: 2 },
  editButton: { borderWidth: 1, borderColor: Colors.border, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  editButtonText: { fontSize: 14, color: Colors.primary, fontWeight: '600' },
  integrationRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.surface, borderRadius: 14, padding: 14, gap: 12, borderWidth: 1, borderColor: Colors.border },
  integrationEmoji: { fontSize: 24 },
  integrationName: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary },
  integrationDesc: { fontSize: 12, color: Colors.textTertiary },
  integrationStatus: { fontSize: 12, color: Colors.textTertiary },
  integrationConnected: { color: Colors.primary },
  integrationAction: { fontSize: 13, color: Colors.primary, fontWeight: '700' },
  integrationActionDestructive: { color: Colors.error },
  upgradeCard: { backgroundColor: Colors.primaryDim, borderRadius: 16, padding: 20, gap: 10, borderWidth: 1, borderColor: Colors.primary + '40' },
  upgradeTitle: { fontSize: 18, fontWeight: '800', color: Colors.textPrimary },
  upgradeDesc: { fontSize: 14, color: Colors.textSecondary, lineHeight: 21 },
  upgradeButton: { backgroundColor: Colors.primary, borderRadius: 12, padding: 14, alignItems: 'center' },
  upgradeButtonText: { color: '#000', fontWeight: '800', fontSize: 15 },
  signOutButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 16 },
  signOutText: { color: Colors.error, fontSize: 15, fontWeight: '600' },
  emptyTemplates: { backgroundColor: Colors.surface, borderRadius: 12, padding: 16, borderWidth: 1, borderColor: Colors.border },
  emptyTemplatesText: { fontSize: 13, color: Colors.textTertiary, lineHeight: 20 },
  templateRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.surface, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: Colors.border, gap: 10 },
  templateName: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary },
  templateMeta: { fontSize: 12, color: Colors.textTertiary, marginTop: 2 },
  templateAction: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: Colors.primaryDim, borderRadius: 8, borderWidth: 1, borderColor: Colors.primary },
  templateActionText: { fontSize: 12, color: Colors.primary, fontWeight: '700' },
  deleteButton: { padding: 6 },
});
