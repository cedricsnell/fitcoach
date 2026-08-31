import { supabase } from './supabase';
import type { HouseholdMember, FitnessGoal, DietType } from '@/types';

export type { HouseholdMember };

// ── Queries ────────────────────────────────────────────────────────────────────

/** Fetch all household members for a user */
export async function loadHousehold(userId: string): Promise<HouseholdMember[]> {
  const { data, error } = await supabase
    .from('household_members')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return (data ?? []) as HouseholdMember[];
}

// ── Mutations ──────────────────────────────────────────────────────────────────

export interface AddMemberInput {
  name: string;
  diet_type?: DietType;
  dietary_restrictions?: string[];
  goal?: FitnessGoal;
  height_cm?: number;
  weight_kg?: number;
}

/** Add a new household member */
export async function addMember(
  userId: string,
  input: AddMemberInput,
): Promise<HouseholdMember> {
  const { data, error } = await supabase
    .from('household_members')
    .insert({
      user_id: userId,
      name: input.name.trim(),
      diet_type: input.diet_type ?? null,
      dietary_restrictions: input.dietary_restrictions ?? [],
      goal: input.goal ?? null,
      height_cm: input.height_cm ?? null,
      weight_kg: input.weight_kg ?? null,
      created_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (error) throw error;
  return data as HouseholdMember;
}

/** Hard-delete a household member */
export async function removeMember(id: string): Promise<void> {
  const { error } = await supabase.from('household_members').delete().eq('id', id);
  if (error) throw error;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

export const DIET_TYPE_LABELS: Record<DietType, string> = {
  standard:      'Standard',
  vegetarian:    'Vegetarian',
  vegan:         'Vegan',
  keto:          'Keto',
  paleo:         'Paleo',
  mediterranean: 'Mediterranean',
};

/** Common dietary restriction options for the picker */
export const COMMON_RESTRICTIONS = [
  'Gluten-free',
  'Dairy-free',
  'No sugar',
  'Nut allergy',
  'Shellfish allergy',
  'Halal',
  'Kosher',
  'Low FODMAP',
];

/**
 * Returns a plain-language string describing what the household needs for dinner.
 * Used as a context hint in the AI coach prompt.
 */
export function householdDinnerContext(members: HouseholdMember[]): string {
  if (members.length === 0) return '';
  const names = members.map((m) => m.name).join(', ');
  const restrictions = [
    ...new Set(members.flatMap((m) => m.dietary_restrictions ?? [])),
  ];
  const restrictionNote = restrictions.length > 0
    ? ` Household restrictions: ${restrictions.join(', ')}.`
    : '';
  return `Cooking dinner for ${members.length + 1} people: you + ${names}.${restrictionNote}`;
}
