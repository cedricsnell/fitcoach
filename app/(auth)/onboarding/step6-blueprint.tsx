import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { router } from 'expo-router';
import { OnboardingShell } from '@/components/ui/OnboardingShell';
import { useAuthStore } from '@/store/authStore';
import { Colors } from '@/constants/colors';

// ── Preset inspirations ───────────────────────────────────────────────────────
const INSPIRATION_PRESETS = [
  'Michele Morrone',
  'Mark Teixeira',
  'Chris Hemsworth',
  'Idris Elba',
  'Michael B. Jordan',
];

// ── Common diet protocols ─────────────────────────────────────────────────────
const PROTOCOL_PRESETS: { name: string; rules: string[] }[] = [
  {
    name: 'Teixeira Baseline',
    rules: ['no gluten', 'no dairy', 'no refined sugar'],
  },
  {
    name: 'Paleo',
    rules: ['no grains', 'no dairy', 'no legumes', 'no processed foods'],
  },
  {
    name: 'Clean Eating',
    rules: ['no processed foods', 'no artificial sweeteners', 'whole foods only'],
  },
  {
    name: 'Standard',
    rules: [],
  },
];

// ── Common favorite foods for quick-add ──────────────────────────────────────
const FOOD_CHIPS = [
  'Chicken', 'Turkey', 'Salmon', 'Tuna', 'Shrimp', 'Cod', 'Beef', 'Bison',
  'Eggs', 'Egg whites', 'Sweet potato', 'Brown rice', 'Jasmine rice', 'Oats',
  'Spinach', 'Arugula', 'Broccoli', 'Zucchini', 'Okra', 'Avocado',
  'Blueberries', 'Raspberries', 'Watermelon', 'Cucumber', 'Celery', 'Pickles',
];

export default function Step6Blueprint() {
  const { profile, updateProfile } = useAuthStore();

  const [inspiration, setInspiration] = useState(profile?.physique_inspiration ?? '');
  const [customInspiration, setCustomInspiration] = useState('');
  const [showCustomInspiration, setShowCustomInspiration] = useState(false);

  const [selectedProtocol, setSelectedProtocol] = useState<typeof PROTOCOL_PRESETS[0] | null>(null);
  const [protocolName, setProtocolName] = useState(profile?.diet_protocol_name ?? '');
  const [protocolRules, setProtocolRules] = useState<string[]>(profile?.diet_protocol_rules ?? []);
  const [customRule, setCustomRule] = useState('');

  const [favoriteFoods, setFavoriteFoods] = useState<string[]>(profile?.favorite_foods ?? []);
  const [cravingNotes, setCravingNotes] = useState(profile?.craving_notes ?? '');

  function selectInspiration(name: string) {
    if (name === '__custom__') {
      setShowCustomInspiration(true);
      setInspiration('');
    } else {
      setInspiration(name);
      setShowCustomInspiration(false);
      setCustomInspiration('');
    }
  }

  function selectProtocol(preset: typeof PROTOCOL_PRESETS[0]) {
    setSelectedProtocol(preset);
    setProtocolName(preset.name);
    setProtocolRules([...preset.rules]);
  }

  function addCustomRule() {
    const rule = customRule.trim().toLowerCase();
    if (rule && !protocolRules.includes(rule)) {
      setProtocolRules((prev) => [...prev, rule]);
    }
    setCustomRule('');
  }

  function removeRule(rule: string) {
    setProtocolRules((prev) => prev.filter((r) => r !== rule));
  }

  function toggleFood(food: string) {
    setFavoriteFoods((prev) =>
      prev.includes(food) ? prev.filter((f) => f !== food) : [...prev, food]
    );
  }

  async function handleFinish() {
    const finalInspiration = showCustomInspiration ? customInspiration.trim() : inspiration;
    await updateProfile({
      physique_inspiration: finalInspiration || undefined,
      diet_protocol_name: protocolName.trim() || undefined,
      diet_protocol_rules: protocolRules.length > 0 ? protocolRules : undefined,
      favorite_foods: favoriteFoods.length > 0 ? favoriteFoods : undefined,
      craving_notes: cravingNotes.trim() || undefined,
      onboarding_complete: true,
    });
    router.replace('/(tabs)');
  }

  return (
    <OnboardingShell
      step={6}
      totalSteps={6}
      title="Your blueprint"
      subtitle="This powers every AI recommendation. Your coach uses this — not generic advice."
      onNext={handleFinish}
      nextLabel="Start Training"
    >
      {/* ── Physique inspiration ─────────────────────────────── */}
      <View style={styles.block}>
        <Text style={styles.label}>Physique Inspiration</Text>
        <Text style={styles.hint}>
          Who are you building toward? Your coach anchors aesthetic goals to this.
        </Text>
        <View style={styles.chips}>
          {INSPIRATION_PRESETS.map((name) => (
            <TouchableOpacity
              key={name}
              style={[styles.chip, inspiration === name && !showCustomInspiration && styles.chipActive]}
              onPress={() => selectInspiration(name)}
            >
              <Text style={[styles.chipText, inspiration === name && !showCustomInspiration && styles.chipTextActive]}>
                {name}
              </Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            style={[styles.chip, showCustomInspiration && styles.chipActive]}
            onPress={() => selectInspiration('__custom__')}
          >
            <Text style={[styles.chipText, showCustomInspiration && styles.chipTextActive]}>
              Other…
            </Text>
          </TouchableOpacity>
        </View>
        {showCustomInspiration && (
          <TextInput
            style={styles.input}
            value={customInspiration}
            onChangeText={setCustomInspiration}
            placeholder="e.g. Dwayne Johnson"
            placeholderTextColor={Colors.textTertiary}
            autoFocus
          />
        )}
      </View>

      {/* ── Diet protocol ────────────────────────────────────── */}
      <View style={styles.block}>
        <Text style={styles.label}>Diet Protocol</Text>
        <Text style={styles.hint}>
          Your coach enforces these rules in every meal plan — no re-explaining needed.
        </Text>
        <View style={styles.chips}>
          {PROTOCOL_PRESETS.map((preset) => (
            <TouchableOpacity
              key={preset.name}
              style={[styles.chip, selectedProtocol?.name === preset.name && styles.chipActive]}
              onPress={() => selectProtocol(preset)}
            >
              <Text style={[styles.chipText, selectedProtocol?.name === preset.name && styles.chipTextActive]}>
                {preset.name}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Active rules */}
        {protocolRules.length > 0 && (
          <View style={styles.rules}>
            {protocolRules.map((rule) => (
              <TouchableOpacity key={rule} style={styles.ruleTag} onPress={() => removeRule(rule)}>
                <Text style={styles.ruleText}>{rule}</Text>
                <Text style={styles.ruleRemove}>×</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Custom rule input */}
        <View style={styles.addRuleRow}>
          <TextInput
            style={[styles.input, styles.addRuleInput]}
            value={customRule}
            onChangeText={setCustomRule}
            placeholder="Add a rule, e.g. no soy"
            placeholderTextColor={Colors.textTertiary}
            onSubmitEditing={addCustomRule}
            returnKeyType="done"
          />
          <TouchableOpacity style={styles.addRuleButton} onPress={addCustomRule}>
            <Text style={styles.addRuleButtonText}>Add</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* ── Favorite foods ───────────────────────────────────── */}
      <View style={styles.block}>
        <Text style={styles.label}>Favorite Foods</Text>
        <Text style={styles.hint}>
          Your meal plans will prioritize these. Tap to select, tap again to deselect.
        </Text>
        <View style={styles.chips}>
          {FOOD_CHIPS.map((food) => (
            <TouchableOpacity
              key={food}
              style={[styles.chip, favoriteFoods.includes(food) && styles.chipActive]}
              onPress={() => toggleFood(food)}
            >
              <Text style={[styles.chipText, favoriteFoods.includes(food) && styles.chipTextActive]}>
                {food}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={styles.selectedCount}>
          {favoriteFoods.length > 0 ? `${favoriteFoods.length} selected` : 'None selected — all foods will be used'}
        </Text>
      </View>

      {/* ── Craving notes ────────────────────────────────────── */}
      <View style={styles.block}>
        <Text style={styles.label}>Craving Notes</Text>
        <Text style={styles.hint}>
          Any texture preferences or recurring cravings? Your coach plans around them.
        </Text>
        <TextInput
          style={[styles.input, styles.inputMultiline]}
          value={cravingNotes}
          onChangeText={setCravingNotes}
          placeholder="e.g. I always want something warm and crunchy in the evening"
          placeholderTextColor={Colors.textTertiary}
          multiline
          numberOfLines={3}
          textAlignVertical="top"
        />
      </View>
    </OnboardingShell>
  );
}

const styles = StyleSheet.create({
  block: { gap: 10, marginBottom: 8 },
  label: {
    fontSize: 14,
    color: Colors.textSecondary,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  hint: {
    fontSize: 13,
    color: Colors.textTertiary,
    lineHeight: 19,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 100,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  chipActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryDim,
  },
  chipText: { fontSize: 13, color: Colors.textSecondary },
  chipTextActive: { color: Colors.primary, fontWeight: '600' },
  selectedCount: { fontSize: 12, color: Colors.textTertiary, marginTop: 2 },
  input: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    color: Colors.textPrimary,
  },
  inputMultiline: { minHeight: 80 },
  rules: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ruleTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 100,
    backgroundColor: Colors.primaryDim,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  ruleText: { fontSize: 13, color: Colors.primary, fontWeight: '600' },
  ruleRemove: { fontSize: 14, color: Colors.primary, fontWeight: '700', lineHeight: 16 },
  addRuleRow: { flexDirection: 'row', gap: 10 },
  addRuleInput: { flex: 1 },
  addRuleButton: {
    backgroundColor: Colors.primaryDim,
    borderRadius: 12,
    paddingHorizontal: 18,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  addRuleButtonText: { color: Colors.primary, fontWeight: '700', fontSize: 14 },
});
