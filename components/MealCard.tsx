import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/constants/colors';
import { MEAL_SLOT_LABELS } from '@/constants/nutrition';
import type { Meal } from '@/types';

interface Props {
  meal: Meal;
  onComplete: (mealId: string) => void;
  onLogFood: (slot: string) => void;
}

export function MealCard({ meal, onComplete, onLogFood }: Props) {
  return (
    <View style={[styles.card, meal.is_completed && styles.cardDone]}>
      <View style={styles.header}>
        <View style={styles.slotBadge}>
          <Text style={styles.slotText}>{MEAL_SLOT_LABELS[meal.slot]}</Text>
        </View>
        <Text style={styles.calories}>{meal.macros.calories} kcal</Text>
      </View>

      <Text style={styles.mealName}>{meal.name}</Text>

      {meal.description && (
        <Text style={styles.description}>{meal.description}</Text>
      )}

      <View style={styles.macroRow}>
        <MacroChip label="P" value={meal.macros.protein_g} color={Colors.protein} />
        <MacroChip label="C" value={meal.macros.carbs_g} color={Colors.carbs} />
        <MacroChip label="F" value={meal.macros.fat_g} color={Colors.fat} />
        <MacroChip label="Fi" value={meal.macros.fiber_g} color={Colors.fiber} />
      </View>

      {meal.ingredients.length > 0 && (
        <View style={styles.ingredients}>
          {meal.ingredients.slice(0, 3).map((ing, i) => (
            <Text key={i} style={styles.ingredient}>· {ing.food_name} ({ing.quantity_g}g)</Text>
          ))}
          {meal.ingredients.length > 3 && (
            <Text style={styles.ingredient}>· +{meal.ingredients.length - 3} more</Text>
          )}
        </View>
      )}

      <View style={styles.footer}>
        <TouchableOpacity style={styles.logButton} onPress={() => onLogFood(meal.slot)}>
          <Ionicons name="add" size={16} color={Colors.primary} />
          <Text style={styles.logButtonText}>Log this meal</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.doneButton, meal.is_completed && styles.doneDone]}
          onPress={() => onComplete(meal.id)}
        >
          <Ionicons name={meal.is_completed ? 'checkmark-circle' : 'checkmark-circle-outline'} size={22} color={meal.is_completed ? Colors.primary : Colors.textTertiary} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

function MacroChip({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <View style={[styles.chip, { borderColor: color + '40' }]}>
      <Text style={[styles.chipLabel, { color }]}>{label}</Text>
      <Text style={styles.chipValue}>{Math.round(value)}g</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 10,
  },
  cardDone: { opacity: 0.6 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  slotBadge: { backgroundColor: Colors.primaryDim, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 4 },
  slotText: { fontSize: 11, color: Colors.primary, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  calories: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  mealName: { fontSize: 17, fontWeight: '800', color: Colors.textPrimary },
  description: { fontSize: 13, color: Colors.textSecondary, lineHeight: 19 },
  macroRow: { flexDirection: 'row', gap: 8 },
  chip: { borderRadius: 8, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 5, alignItems: 'center' },
  chipLabel: { fontSize: 11, fontWeight: '700' },
  chipValue: { fontSize: 12, color: Colors.textPrimary, fontWeight: '600' },
  ingredients: { gap: 2 },
  ingredient: { fontSize: 12, color: Colors.textTertiary },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  logButton: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  logButtonText: { color: Colors.primary, fontSize: 13, fontWeight: '600' },
  doneButton: { padding: 4 },
  doneDone: {},
});
