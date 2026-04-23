import { supabase } from './supabase';
import type { CoachMessage, MealPlan, UserProfile, HealthSignal } from '@/types';

export interface CoachContext {
  profile: UserProfile;
  todayPlan: MealPlan;
  todaySignals?: Partial<HealthSignal>;
  recentMessages: CoachMessage[];
}

export async function sendCoachMessage(
  userId: string,
  message: string,
  context: CoachContext
): Promise<CoachMessage> {
  const { data, error } = await supabase.functions.invoke('ai-coach', {
    body: { userId, message, context },
  });

  if (error) throw new Error(`Coach error: ${error.message}`);
  return data as CoachMessage;
}

export async function loadConversationHistory(userId: string, limit = 20): Promise<CoachMessage[]> {
  const { data, error } = await supabase
    .from('coach_messages')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
    .limit(limit);

  if (error) throw error;
  return data as CoachMessage[];
}

export async function saveCoachMessage(
  userId: string,
  message: Omit<CoachMessage, 'id'>
): Promise<CoachMessage> {
  const { data, error } = await supabase
    .from('coach_messages')
    .insert({ ...message, user_id: userId })
    .select()
    .single();

  if (error) throw error;
  return data as CoachMessage;
}

// Quick context-aware prompts for common scenarios
export function buildQuickPrompt(scenario: string): string {
  const prompts: Record<string, string> = {
    restaurant: "I have a restaurant dinner tonight. Can you adjust my plan for the rest of the day to give me more flexibility?",
    travel: "I'm traveling today and won't have my usual food options. How should I adjust my plan?",
    sick: "I'm not feeling well today. What should I eat and how should my targets change?",
    cheat_meal: "I want to have a cheat meal tonight. Can you help me plan the rest of my day around it?",
    workout: "I just finished a tough workout. What should I eat now?",
    hangover: "I drank more than expected last night. How should I approach eating today?",
    vacation: "I'm going on vacation for a week. How should I think about nutrition while traveling?",
  };
  return prompts[scenario] ?? '';
}
