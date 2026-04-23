import { supabase } from './supabase';
import type { MacroTargets, MealPlan, UserProfile, HealthSignal } from '@/types';
import { ADJUSTMENT_THRESHOLDS } from '@/constants/nutrition';

export async function generateMealPlan(
  profile: UserProfile,
  targets: MacroTargets,
  date: string
): Promise<MealPlan> {
  const { data, error } = await supabase.functions.invoke('generate-meal-plan', {
    body: { profile, targets, date },
  });

  if (error) throw new Error(`Meal plan generation failed: ${error.message}`);
  return data as MealPlan;
}

export async function getTodayPlan(userId: string, date: string): Promise<MealPlan | null> {
  const { data, error } = await supabase
    .from('meal_plans')
    .select('*, meals(*)')
    .eq('user_id', userId)
    .eq('date', date)
    .maybeSingle();

  if (error) throw error;
  return data as MealPlan | null;
}

export async function adjustPlanForSignals(
  plan: MealPlan,
  signals: Partial<HealthSignal>
): Promise<{ adjustedTargets: MacroTargets; reason: string } | null> {
  const reasons: string[] = [];
  let calorieAdjust = 0;
  let proteinBoost = 0;

  if (signals.sleep_hours && signals.sleep_hours < ADJUSTMENT_THRESHOLDS.poor_sleep_hours) {
    calorieAdjust -= 100;
    reasons.push(`short sleep (${signals.sleep_hours}h)`);
  }
  if (signals.sleep_quality && signals.sleep_quality <= ADJUSTMENT_THRESHOLDS.poor_sleep_quality) {
    calorieAdjust -= 50;
    reasons.push('poor sleep quality');
  }
  if (signals.illness_flag) {
    calorieAdjust -= 200;
    proteinBoost += 20;
    reasons.push('illness recovery mode');
  }
  if (signals.stress_level && signals.stress_level >= 4) {
    calorieAdjust -= 100;
    reasons.push('high stress');
  }
  if (signals.steps && signals.steps < ADJUSTMENT_THRESHOLDS.low_steps) {
    calorieAdjust -= 50;
    reasons.push('low activity');
  }

  if (reasons.length === 0) return null;

  return {
    adjustedTargets: {
      ...plan.targets,
      calories: Math.max(1200, plan.targets.calories + calorieAdjust),
      protein_g: plan.targets.protein_g + proteinBoost,
    },
    reason: `Adjusted for: ${reasons.join(', ')}.`,
  };
}

export function computeRemainingMacros(plan: MealPlan): MacroTargets {
  return {
    calories: Math.max(0, plan.targets.calories - plan.actuals.calories),
    protein_g: Math.max(0, plan.targets.protein_g - plan.actuals.protein_g),
    carbs_g: Math.max(0, plan.targets.carbs_g - plan.actuals.carbs_g),
    fat_g: Math.max(0, plan.targets.fat_g - plan.actuals.fat_g),
    fiber_g: Math.max(0, plan.targets.fiber_g - plan.actuals.fiber_g),
  };
}

export function detectMacroOverages(plan: MealPlan): string[] {
  const overages: string[] = [];
  const pct = ADJUSTMENT_THRESHOLDS.macro_overage_pct / 100;

  if (plan.actuals.protein_g > plan.targets.protein_g * (1 + pct)) overages.push('protein');
  if (plan.actuals.carbs_g > plan.targets.carbs_g * (1 + pct)) overages.push('carbs');
  if (plan.actuals.fat_g > plan.targets.fat_g * (1 + pct)) overages.push('fat');
  if (plan.actuals.calories > plan.targets.calories * (1 + pct)) overages.push('calories');
  if ((plan.actuals.alcohol_g ?? 0) > ADJUSTMENT_THRESHOLDS.alcohol_units * 14) overages.push('alcohol');

  return overages;
}
