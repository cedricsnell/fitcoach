import { useState, useEffect } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Alert, Switch, Platform, Modal, TextInput, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '@/store/authStore';
import { isOuraConnected, disconnectOura } from '@/lib/oura';
import { parseRenphoCSV, renphoToBodyMetric } from '@/lib/renpho';
import {
  loadHousehold, addMember, removeMember,
  DIET_TYPE_LABELS, COMMON_RESTRICTIONS,
} from '@/lib/household';
import type { HouseholdMember } from '@/types';
import { supabase } from '@/lib/supabase';
import { Colors } from '@/constants/colors';
import { calculateMacroTargets, calculateTDEE } from '@/constants/nutrition';
import type { DietType } from '@/types';

const DIET_TYPES: DietType[] = ['standard', 'vegetarian', 'vegan', 'keto', 'paleo', 'mediterranean'];

export default function ProfileScreen() {
  const { profile, signOut, session } = useAuthStore();
  const [ouraConnected, setOuraConnected] = useState(false);
  const userId = session?.user?.id;

  // Household state
  const [members, setMembers] = useState<HouseholdMember[]>([]);
  const [showAddMember, setShowAddMember] = useState(false);
  const [memberName, setMemberName] = useState('');
  const [memberDiet, setMemberDiet] = useState<DietType>('standard');
  const [memberRestrictions, setMemberRestrictions] = useState<string[]>([]);
  const [savingMember, setSavingMember] = useState(false);

  // Fixed: useEffect instead of incorrect useState(side-effect) pattern
  useEffect(() => { isOuraConnected().then(setOuraConnected); }, []);
  useEffect(() => { if (userId) loadHousehold(userId).then(setMembers).catch(() => {}); }, [userId]);

  const macros = profile ? calculateMacroTargets(profile) : null;
  const tdee = profile ? calculateTDEE(profile) : null;

  // ── Handlers ─────────────────────────────────────────────────────────────────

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

  async function handleSignOut() {
    Alert.alert('Sign Out', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: signOut },
    ]);
  }

  function resetMemberForm() {
    setMemberName('');
    setMemberDiet('standard');
    setMemberRestrictions([]);
  }

  async function handleAddMember() {
    if (!memberName.trim() || !userId) return;
    setSavingMember(true);
    try {
      const m = await addMember(userId, {
        name: memberName.trim(),
        diet_type: memberDiet,
        dietary_restrictions: memberRestrictions,
      });
      setMembers((prev) => [...prev, m]);
      setShowAddMember(false);
      resetMemberForm();
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setSavingMember(false);
    }
  }

  function handleRemoveMember(id: string, name: string) {
    Alert.alert(`Remove ${name}?`, 'They will be removed from household-aware cooking suggestions.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await removeMember(id);
            setMembers((prev) => prev.filter((m) => m.id !== id));
          } catch (e: any) {
            Alert.alert('Error', e.message);
          }
        },
      },
    ]);
  }

  function toggleRestriction(r: string) {
    setMemberRestrictions((prev) =>
      prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]
    );
  }

  if (!profile) return null;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>

      {/* ── Add household member modal ──────────────────────────────────────── */}
      <Modal
        visible={showAddMember}
        transparent
        animationType="slide"
        onRequestClose={() => { setShowAddMember(false); resetMemberForm(); }}
      >
        <View style={styles.sheetOverlay}>
          <ScrollView style={styles.sheet} contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
            <Text style={styles.sheetTitle}>Add Household Member</Text>

            <Text style={styles.fieldLabel}>Name</Text>
            <TextInput
              style={styles.fieldInput}
              value={memberName}
              onChangeText={setMemberName}
              placeholder="e.g. Partner, Kid, Roommate"
              placeholderTextColor={Colors.textTertiary}
              autoFocus
            />

            <Text style={styles.fieldLabel}>Diet Type</Text>
            <View style={styles.dietChips}>
              {DIET_TYPES.map((d) => (
                <TouchableOpacity
                  key={d}
                  style={[styles.dietChip, memberDiet === d && styles.dietChipActive]}
                  onPress={() => setMemberDiet(d)}
                >
                  <Text style={[styles.dietChipText, memberDiet === d && styles.dietChipTextActive]}>
                    {DIET_TYPE_LABELS[d]}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.fieldLabel}>Dietary Restrictions</Text>
            <View style={styles.restrictionChips}>
              {COMMON_RESTRICTIONS.map((r) => (
                <TouchableOpacity
                  key={r}
                  style={[styles.restrictionChip, memberRestrictions.includes(r) && styles.restrictionChipActive]}
                  onPress={() => toggleRestriction(r)}
                >
                  <Text style={[styles.restrictionChipText, memberRestrictions.includes(r) && styles.restrictionChipTextActive]}>
                    {r}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.sheetActions}>
              <TouchableOpacity style={styles.sheetCancel} onPress={() => { setShowAddMember(false); resetMemberForm(); }}>
                <Text style={styles.sheetCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.sheetSave, (!memberName.trim() || savingMember) && { opacity: 0.5 }]}
                onPress={handleAddMember}
                disabled={!memberName.trim() || savingMember}
              >
                {savingMember
                  ? <ActivityIndicator color="#000" size="small" />
                  : <Text style={styles.sheetSaveText}>Add Member</Text>
                }
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* ── Main scroll ──────────────────────────────────────────────────────── */}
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

        {/* ── Household ──────────────────────────────────────────────────────── */}
        <View style={styles.section}>
          <View style={styles.sectionRow}>
            <Text style={styles.sectionTitle}>Household</Text>
            <TouchableOpacity style={styles.addMemberBtn} onPress={() => setShowAddMember(true)}>
              <Ionicons name="add" size={16} color={Colors.primary} />
              <Text style={styles.addMemberText}>Add</Text>
            </TouchableOpacity>
          </View>

          {members.length === 0 ? (
            <View style={styles.householdEmpty}>
              <Text style={styles.householdEmptyText}>
                Add household members so FitCoach can scale dinner portions and account for their dietary restrictions when planning.
              </Text>
            </View>
          ) : (
            <>
              {members.map((m) => (
                <View key={m.id} style={styles.memberCard}>
                  <View style={styles.memberAvatar}>
                    <Text style={styles.memberAvatarText}>{m.name.charAt(0).toUpperCase()}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.memberName}>{m.name}</Text>
                    <View style={styles.memberMeta}>
                      {m.diet_type && m.diet_type !== 'standard' && (
                        <View style={styles.dietBadge}>
                          <Text style={styles.dietBadgeText}>{DIET_TYPE_LABELS[m.diet_type]}</Text>
                        </View>
                      )}
                      {(m.dietary_restrictions ?? []).map((r) => (
                        <View key={r} style={styles.restrictionBadge}>
                          <Text style={styles.restrictionBadgeText}>{r}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                  <TouchableOpacity onPress={() => handleRemoveMember(m.id, m.name)} hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}>
                    <Ionicons name="close-circle-outline" size={20} color={Colors.textTertiary} />
                  </TouchableOpacity>
                </View>
              ))}
              <Text style={styles.householdNote}>
                Cooking for {members.length + 1} tonight — FitCoach will scale dinner portions accordingly.
              </Text>
            </>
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

// ── Sub-components ─────────────────────────────────────────────────────────────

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

// ── Styles ─────────────────────────────────────────────────────────────────────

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
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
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

  // ── Household ──────────────────────────────────────────────────────────────
  addMemberBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: Colors.primaryDim, borderRadius: 100, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: Colors.primary + '40' },
  addMemberText: { fontSize: 13, color: Colors.primary, fontWeight: '700' },
  householdEmpty: { backgroundColor: Colors.surface, borderRadius: 14, padding: 18, borderWidth: 1, borderColor: Colors.border },
  householdEmptyText: { fontSize: 14, color: Colors.textTertiary, lineHeight: 21 },
  memberCard: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: Colors.surface, borderRadius: 14, padding: 14, gap: 12, borderWidth: 1, borderColor: Colors.border },
  memberAvatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: Colors.primaryDim, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: Colors.primary + '60' },
  memberAvatarText: { color: Colors.primary, fontWeight: '800', fontSize: 16 },
  memberName: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary, marginBottom: 6 },
  memberMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dietBadge: { backgroundColor: Colors.primaryDim, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1, borderColor: Colors.primary + '40' },
  dietBadgeText: { fontSize: 11, color: Colors.primary, fontWeight: '700' },
  restrictionBadge: { backgroundColor: Colors.surface, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1, borderColor: Colors.border },
  restrictionBadgeText: { fontSize: 11, color: Colors.textSecondary, fontWeight: '500' },
  householdNote: { fontSize: 13, color: Colors.textTertiary, textAlign: 'center', paddingTop: 4, fontStyle: 'italic' },

  // ── Add member bottom sheet ────────────────────────────────────────────────
  sheetOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: Colors.surfaceElevated, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: '85%' },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: Colors.textPrimary, marginBottom: 16 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6, marginTop: 14 },
  fieldInput: { backgroundColor: Colors.surface, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: Colors.textPrimary, borderWidth: 1, borderColor: Colors.border },
  dietChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dietChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 100, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  dietChipActive: { backgroundColor: Colors.primaryDim, borderColor: Colors.primary },
  dietChipText: { fontSize: 13, color: Colors.textSecondary, fontWeight: '500' },
  dietChipTextActive: { color: Colors.primary, fontWeight: '700' },
  restrictionChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  restrictionChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  restrictionChipActive: { backgroundColor: Colors.primaryDim, borderColor: Colors.primary },
  restrictionChipText: { fontSize: 12, color: Colors.textSecondary },
  restrictionChipTextActive: { color: Colors.primary, fontWeight: '600' },
  sheetActions: { flexDirection: 'row', gap: 10, marginTop: 20 },
  sheetCancel: { flex: 1, borderWidth: 1, borderColor: Colors.border, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  sheetCancelText: { fontSize: 15, color: Colors.textSecondary, fontWeight: '600' },
  sheetSave: { flex: 2, backgroundColor: Colors.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  sheetSaveText: { fontSize: 15, color: '#000', fontWeight: '800' },
});
