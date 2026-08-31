import { supabase } from './supabase';
import type { UserProfile, Food } from '@/types';

// ── Types ─────────────────────────────────────────────────────────────────────

export type CompatibilityVerdict = 'compatible' | 'caution' | 'avoid';

export interface SupplementCheckResult {
  verdict: CompatibilityVerdict;
  headline: string;       // One short sentence, e.g. "Fits your Teixeira Baseline"
  reason: string;         // Full explanation — references their specific rules/goals
  macro_fit?: string;     // Optional: "Adds 25g protein, 1g carb — fits your remaining budget"
  flag_detail?: string;   // Populated when verdict is caution or avoid
}

// ── AI check ──────────────────────────────────────────────────────────────────

/**
 * Send a scanned food/supplement to the AI coach for a profile-aware
 * compatibility verdict. Calls the `check-supplement` Supabase edge function
 * which injects the user's dietary_restrictions, diet_protocol_rules, and goal.
 *
 * Falls back to a heuristic check if the edge function is unavailable.
 */
export async function checkProductCompatibility(
  food: Food,
  profile: UserProfile,
  remainingMacros?: { calories: number; protein_g: number; carbs_g: number; fat_g: number },
): Promise<SupplementCheckResult> {
  try {
    const { data, error } = await supabase.functions.invoke('check-supplement', {
      body: {
        food: {
          name: food.name,
          brand: food.brand,
          calories_per_100g: food.calories_per_100g,
          protein_per_100g: food.protein_per_100g,
          carbs_per_100g: food.carbs_per_100g,
          fat_per_100g: food.fat_per_100g,
          ingredients_text: (food as any).ingredients_text,
        },
        profile: {
          goal: profile.goal,
          diet_type: profile.diet_type,
          dietary_restrictions: profile.dietary_restrictions,
          // Blueprint fields (available after feat/rich-profile is merged)
          diet_protocol_name: (profile as any).diet_protocol_name,
          diet_protocol_rules: (profile as any).diet_protocol_rules,
          physique_inspiration: (profile as any).physique_inspiration,
        },
        remaining_macros: remainingMacros,
      },
    });

    if (error) throw error;
    return data as SupplementCheckResult;
  } catch {
    // Graceful fallback: run a local heuristic so the scan never silently fails.
    return heuristicCheck(food, profile, remainingMacros);
  }
}

// ── Local heuristic fallback ──────────────────────────────────────────────────

function heuristicCheck(
  food: Food,
  profile: UserProfile,
  remaining?: { calories: number; protein_g: number; carbs_g: number; fat_g: number },
): SupplementCheckResult {
  const restrictions: string[] = [
    ...(profile.dietary_restrictions ?? []),
    ...((profile as any).diet_protocol_rules ?? []),
  ].map((r: string) => r.toLowerCase());

  const name = food.name.toLowerCase();
  const brand = (food.brand ?? '').toLowerCase();

  const flags: string[] = [];

  // Dairy check
  if (restrictions.some((r) => r.includes('dairy') || r.includes('milk'))) {
    const dairyTerms = ['whey', 'casein', 'milk', 'dairy', 'cheese', 'yogurt', 'cream', 'lactose'];
    if (dairyTerms.some((t) => name.includes(t) || brand.includes(t))) {
      flags.push('contains dairy');
    }
  }

  // Gluten check
  if (restrictions.some((r) => r.includes('gluten') || r.includes('wheat'))) {
    const glutenTerms = ['wheat', 'gluten', 'barley', 'rye', 'malt', 'soy sauce'];
    if (glutenTerms.some((t) => name.includes(t))) {
      flags.push('may contain gluten');
    }
  }

  // Sugar check
  if (restrictions.some((r) => r.includes('sugar') || r.includes('refined'))) {
    if (food.carbs_per_100g > 40 && name.includes('bar')) {
      flags.push('high sugar content');
    }
  }

  // Macro fit check
  let macro_fit: string | undefined;
  if (remaining) {
    const servingProtein = (food.protein_per_100g / 100) * food.serving_size_g;
    const servingCals = (food.calories_per_100g / 100) * food.serving_size_g;
    const fits = servingCals <= remaining.calories + 50 && servingProtein <= remaining.protein_g + 10;
    macro_fit = fits
      ? `Adds ~${Math.round(servingProtein)}g protein, ~${Math.round(servingCals)} kcal — fits your remaining budget`
      : `Adds ~${Math.round(servingCals)} kcal — may exceed today's remaining ${Math.round(remaining.calories)} kcal`;
  }

  if (flags.length === 0) {
    return {
      verdict: 'compatible',
      headline: 'Looks compatible with your protocol',
      reason: `No conflicts found with your dietary restrictions. ${food.name} appears safe to include.`,
      macro_fit,
    };
  }

  if (flags.length === 1) {
    return {
      verdict: 'caution',
      headline: `Caution — ${flags[0]}`,
      reason: `${food.name} ${flags[0]}. Check the label carefully before including it.`,
      macro_fit,
      flag_detail: flags.join('; '),
    };
  }

  return {
    verdict: 'avoid',
    headline: `Avoid — conflicts with your protocol`,
    reason: `${food.name} conflicts with: ${flags.join(', ')}. Choose an alternative that fits your ${(profile as any).diet_protocol_name ?? 'dietary protocol'}.`,
    macro_fit,
    flag_detail: flags.join('; '),
  };
}
