import { supabase } from './supabase';
import type { SkillGoal, SkillMilestone, SkillCategory } from '@/types';

export type { SkillGoal, SkillMilestone, SkillCategory };

// ── Queries ────────────────────────────────────────────────────────────────────

/** Fetch all skill goals for a user, newest first */
export async function loadSkillGoals(userId: string): Promise<SkillGoal[]> {
  const { data, error } = await supabase
    .from('skill_goals')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as SkillGoal[];
}

// ── Mutations ──────────────────────────────────────────────────────────────────

export interface CreateSkillGoalInput {
  name: string;
  category: SkillCategory;
  progression_level: number;         // 0–10
  current_progression_note: string;
  limiter_note?: string;
  protocol_reference?: string;
  target_date?: string;              // ISO date string
}

/** Create a new skill goal */
export async function createSkillGoal(
  userId: string,
  input: CreateSkillGoalInput,
): Promise<SkillGoal> {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('skill_goals')
    .insert({
      user_id: userId,
      name: input.name,
      category: input.category,
      progression_level: input.progression_level,
      current_progression_note: input.current_progression_note,
      limiter_note: input.limiter_note ?? null,
      protocol_reference: input.protocol_reference ?? null,
      target_date: input.target_date ?? null,
      achieved: false,
      milestones: [],
      created_at: now,
      updated_at: now,
    })
    .select()
    .single();

  if (error) throw error;
  return data as SkillGoal;
}

/** Update the progression level and descriptive note for a skill */
export async function updateProgression(
  id: string,
  level: number,
  note: string,
): Promise<void> {
  const { error } = await supabase
    .from('skill_goals')
    .update({
      progression_level: Math.min(10, Math.max(0, level)),
      current_progression_note: note,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);

  if (error) throw error;
}

/** Append a milestone to a skill goal's milestones JSONB array */
export async function logMilestone(
  goal: SkillGoal,
  note: string,
): Promise<SkillGoal> {
  const milestone: SkillMilestone = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    skill_goal_id: goal.id,
    note,
    logged_at: new Date().toISOString(),
  };

  const updatedMilestones = [...goal.milestones, milestone];

  const { data, error } = await supabase
    .from('skill_goals')
    .update({
      milestones: updatedMilestones,
      updated_at: new Date().toISOString(),
    })
    .eq('id', goal.id)
    .select()
    .single();

  if (error) throw error;
  return data as SkillGoal;
}

/** Mark a skill goal as achieved */
export async function markAchieved(id: string): Promise<void> {
  const { error } = await supabase
    .from('skill_goals')
    .update({ achieved: true, progression_level: 10, updated_at: new Date().toISOString() })
    .eq('id', id);

  if (error) throw error;
}

/** Hard-delete a skill goal */
export async function deleteSkillGoal(id: string): Promise<void> {
  const { error } = await supabase.from('skill_goals').delete().eq('id', id);
  if (error) throw error;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

export const SKILL_CATEGORY_LABELS: Record<SkillCategory, string> = {
  rings:        'Rings',
  parallettes:  'Parallettes',
  ground:       'Floor/Ground',
  flexibility:  'Flexibility',
  striking:     'Muay Thai',
  other:        'Other',
};

export const SKILL_CATEGORY_EMOJIS: Record<SkillCategory, string> = {
  rings:        '○',
  parallettes:  '⊥',
  ground:       '◻',
  flexibility:  '◈',
  striking:     '◆',
  other:        '·',
};
