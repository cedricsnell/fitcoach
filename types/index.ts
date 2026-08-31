// ── User & Profile ────────────────────────────────────────────────────────────

export type Gender = 'male' | 'female' | 'other';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
export type FitnessGoal = 'lose_fat' | 'maintain' | 'build_muscle' | 'recomp';
export type DietType = 'standard' | 'vegetarian' | 'vegan' | 'keto' | 'paleo' | 'mediterranean';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  avatar_url?: string;
  age: number;
  gender: Gender;
  height_cm: number;
  weight_kg: number;
  body_fat_pct?: number;
  activity_level: ActivityLevel;
  goal: FitnessGoal;
  diet_type: DietType;
  dietary_restrictions: string[];
  meals_per_day: number;
  subscription_status: SubscriptionStatus;
  created_at: string;
  updated_at: string;
}

export type SubscriptionStatus = 'active' | 'trialing' | 'inactive' | 'canceled';

// ── Nutrition ─────────────────────────────────────────────────────────────────

export interface MacroTargets {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
}

export interface MacroActuals {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  alcohol_g?: number;
}

export interface Food {
  id: string;
  name: string;
  brand?: string;
  serving_size_g: number;
  serving_description: string;
  calories_per_100g: number;
  protein_per_100g: number;
  carbs_per_100g: number;
  fat_per_100g: number;
  fiber_per_100g: number;
  alcohol_per_100g?: number;
  barcode?: string;
  source: 'openfoodfacts' | 'custom' | 'usda';
}

export interface FoodLogEntry {
  id: string;
  user_id: string;
  food_id: string;
  food: Food;
  meal_slot: MealSlot;
  serving_qty: number;
  serving_size_g: number;
  logged_at: string;
  macros: MacroActuals;
}

export type MealSlot = 'breakfast' | 'morning_snack' | 'lunch' | 'afternoon_snack' | 'dinner' | 'evening_snack';

// ── Meal Planning ─────────────────────────────────────────────────────────────

export interface Meal {
  id: string;
  name: string;
  slot: MealSlot;
  description?: string;
  ingredients: MealIngredient[];
  macros: MacroActuals;
  prep_minutes: number;
  is_completed: boolean;
  is_swapped: boolean;
}

export interface MealIngredient {
  food_id: string;
  food_name: string;
  quantity_g: number;
  macros: MacroActuals;
}

export interface MealPlan {
  id: string;
  user_id: string;
  date: string;
  meals: Meal[];
  targets: MacroTargets;
  actuals: MacroActuals;
  remaining: MacroActuals;
  adjustment_reason?: string;
  generated_at: string;
  last_adjusted_at: string;
}

// ── Health Signals ────────────────────────────────────────────────────────────

export interface HealthSignal {
  id: string;
  user_id: string;
  date: string;
  sleep_hours?: number;
  sleep_quality?: number;       // 1–5
  resting_heart_rate?: number;
  hrv?: number;
  steps?: number;
  active_calories?: number;
  illness_flag: boolean;
  illness_severity?: number;    // 1–3
  stress_level?: number;        // 1–5
  notes?: string;
  source: HealthSource;
}

export type HealthSource = 'apple_healthkit' | 'oura' | 'google_fit' | 'renpho' | 'manual';

export interface BodyMetric {
  id: string;
  user_id: string;
  recorded_at: string;
  weight_kg: number;
  body_fat_pct?: number;
  muscle_mass_kg?: number;
  bmi?: number;
  source: HealthSource;
}

// ── AI Coach ──────────────────────────────────────────────────────────────────

export interface CoachMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
  plan_adjustment?: PlanAdjustment;
}

export interface PlanAdjustment {
  trigger: AdjustmentTrigger;
  summary: string;
  macro_delta?: Partial<MacroTargets>;
  meal_swaps?: MealSwap[];
}

export type AdjustmentTrigger =
  | 'macro_overage'
  | 'alcohol_consumed'
  | 'poor_sleep'
  | 'illness'
  | 'high_stress'
  | 'low_steps'
  | 'user_event'
  | 'restaurant'
  | 'travel'
  | 'workout_completed'
  | 'manual';

export interface MealSwap {
  original_meal_id: string;
  replacement_meal: Partial<Meal>;
  reason: string;
}

// ── Health Integrations ───────────────────────────────────────────────────────

export interface OuraToken {
  access_token: string;
  refresh_token: string;
  expires_at: number;
}

export interface RenphoData {
  date: string;
  weight_kg: number;
  body_fat_pct: number;
  muscle_mass_kg: number;
  bmi: number;
  bmr: number;
}

// ── Skill Goals ───────────────────────────────────────────────────────────────

export type SkillCategory = 'rings' | 'parallettes' | 'ground' | 'flexibility' | 'striking' | 'other';

export interface SkillGoal {
  id: string;
  user_id: string;
  name: string;
  category: SkillCategory;
  progression_level: number;        // 0–10
  current_progression_note: string;
  limiter_note?: string;
  protocol_reference?: string;
  target_date?: string;
  achieved: boolean;
  milestones: SkillMilestone[];
  created_at: string;
  updated_at: string;
}

export interface SkillMilestone {
  id: string;
  skill_goal_id: string;
  note: string;
  logged_at: string;
}

// ── Household ─────────────────────────────────────────────────────────────────

export interface HouseholdMember {
  id: string;
  user_id: string;
  name: string;
  height_cm?: number;
  weight_kg?: number;
  goal?: FitnessGoal;
  diet_type?: DietType;
  dietary_restrictions?: string[];
  created_at: string;
}

// ── Blueprint (rich onboarding) ───────────────────────────────────────────────

// Extended fields on UserProfile — added during blueprint onboarding step.
// These live as nullable columns on the profiles table.
declare module './index' {
  interface UserProfile {
    physique_inspiration?: string;
    diet_protocol_name?: string;
    diet_protocol_rules?: string[];
    favorite_foods?: string[];
    craving_notes?: string;
    onboarding_complete?: boolean;
  }
}
