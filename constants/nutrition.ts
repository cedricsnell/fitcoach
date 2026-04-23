import type { ActivityLevel, FitnessGoal, Gender, MacroTargets, UserProfile } from '@/types';

// Activity multipliers for TDEE (Mifflin-St Jeor)
const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

// Calorie adjustments per goal
const GOAL_ADJUSTMENTS: Record<FitnessGoal, number> = {
  lose_fat: -500,
  maintain: 0,
  build_muscle: 300,
  recomp: -200,
};

export function calculateBMR(profile: Pick<UserProfile, 'gender' | 'weight_kg' | 'height_cm' | 'age'>): number {
  // Mifflin-St Jeor
  const base = 10 * profile.weight_kg + 6.25 * profile.height_cm - 5 * profile.age;
  return profile.gender === 'male' ? base + 5 : base - 161;
}

export function calculateTDEE(profile: Pick<UserProfile, 'gender' | 'weight_kg' | 'height_cm' | 'age' | 'activity_level'>): number {
  return Math.round(calculateBMR(profile) * ACTIVITY_MULTIPLIERS[profile.activity_level]);
}

export function calculateMacroTargets(profile: UserProfile): MacroTargets {
  const tdee = calculateTDEE(profile);
  const targetCalories = Math.max(1200, tdee + GOAL_ADJUSTMENTS[profile.goal]);

  // Protein: 2.2g per kg lean body mass (or 1.8g/kg bodyweight if no BF% data)
  const leanMass = profile.body_fat_pct
    ? profile.weight_kg * (1 - profile.body_fat_pct / 100)
    : profile.weight_kg * 0.85;
  const protein_g = Math.round(leanMass * 2.2);

  // Fat: 25% of calories
  const fat_g = Math.round((targetCalories * 0.25) / 9);

  // Carbs: fill remaining calories
  const remaining = targetCalories - protein_g * 4 - fat_g * 9;
  const carbs_g = Math.round(Math.max(50, remaining / 4));

  // Fiber: 14g per 1000 kcal
  const fiber_g = Math.round((targetCalories / 1000) * 14);

  return {
    calories: targetCalories,
    protein_g,
    carbs_g,
    fat_g,
    fiber_g,
  };
}

export function calculateBMI(weight_kg: number, height_cm: number): number {
  const height_m = height_cm / 100;
  return Math.round((weight_kg / (height_m * height_m)) * 10) / 10;
}

export function getBMICategory(bmi: number): string {
  if (bmi < 18.5) return 'Underweight';
  if (bmi < 25) return 'Normal';
  if (bmi < 30) return 'Overweight';
  return 'Obese';
}

export const MEAL_SLOTS = ['breakfast', 'morning_snack', 'lunch', 'afternoon_snack', 'dinner', 'evening_snack'] as const;

export const MEAL_SLOT_LABELS: Record<string, string> = {
  breakfast: 'Breakfast',
  morning_snack: 'Morning Snack',
  lunch: 'Lunch',
  afternoon_snack: 'Afternoon Snack',
  dinner: 'Dinner',
  evening_snack: 'Evening Snack',
};

// Approximate calorie distribution per meal slot
export const MEAL_CALORIE_SPLIT: Record<string, number> = {
  breakfast: 0.25,
  morning_snack: 0.08,
  lunch: 0.30,
  afternoon_snack: 0.07,
  dinner: 0.25,
  evening_snack: 0.05,
};

// Signals that trigger a meal plan adjustment
export const ADJUSTMENT_THRESHOLDS = {
  macro_overage_pct: 10,        // >10% over any macro triggers adjustment
  alcohol_units: 2,              // >2 standard drinks triggers adjustment
  poor_sleep_hours: 6,           // <6h sleep
  poor_sleep_quality: 2,         // quality ≤2/5
  illness_severity_adjust: true, // any illness triggers adjustment
  low_steps: 3000,               // <3000 steps reduces calorie target slightly
};
