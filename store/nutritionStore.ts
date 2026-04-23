import { create } from 'zustand';
import { format } from 'date-fns';
import { supabase } from '@/lib/supabase';
import { detectMacroOverages } from '@/lib/mealplanner';
import type { FoodLogEntry, MacroActuals, MealPlan } from '@/types';

interface NutritionState {
  todayPlan: MealPlan | null;
  foodLog: FoodLogEntry[];
  actuals: MacroActuals;
  overages: string[];
  loading: boolean;
  setTodayPlan: (plan: MealPlan) => void;
  loadTodayLog: (userId: string) => Promise<void>;
  addFoodEntry: (entry: Omit<FoodLogEntry, 'id'>) => Promise<void>;
  removeFoodEntry: (entryId: string) => Promise<void>;
  updateActuals: () => void;
}

const emptyActuals = (): MacroActuals => ({
  calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0, alcohol_g: 0,
});

export const useNutritionStore = create<NutritionState>((set, get) => ({
  todayPlan: null,
  foodLog: [],
  actuals: emptyActuals(),
  overages: [],
  loading: false,

  setTodayPlan: (plan) => {
    set({ todayPlan: plan });
    get().updateActuals();
  },

  loadTodayLog: async (userId: string) => {
    set({ loading: true });
    const today = format(new Date(), 'yyyy-MM-dd');

    const { data, error } = await supabase
      .from('food_logs')
      .select('*, food:foods(*)')
      .eq('user_id', userId)
      .gte('logged_at', `${today}T00:00:00`)
      .lte('logged_at', `${today}T23:59:59`);

    if (!error) {
      set({ foodLog: data as FoodLogEntry[], loading: false });
      get().updateActuals();
    } else {
      set({ loading: false });
    }
  },

  addFoodEntry: async (entry) => {
    const { data, error } = await supabase
      .from('food_logs')
      .insert(entry)
      .select('*, food:foods(*)')
      .single();

    if (!error) {
      set((s) => ({ foodLog: [...s.foodLog, data as FoodLogEntry] }));
      get().updateActuals();
    }
  },

  removeFoodEntry: async (entryId: string) => {
    await supabase.from('food_logs').delete().eq('id', entryId);
    set((s) => ({ foodLog: s.foodLog.filter((e) => e.id !== entryId) }));
    get().updateActuals();
  },

  updateActuals: () => {
    const log = get().foodLog;
    const actuals = log.reduce(
      (acc, entry) => ({
        calories: acc.calories + entry.macros.calories,
        protein_g: acc.protein_g + entry.macros.protein_g,
        carbs_g: acc.carbs_g + entry.macros.carbs_g,
        fat_g: acc.fat_g + entry.macros.fat_g,
        fiber_g: acc.fiber_g + entry.macros.fiber_g,
        alcohol_g: (acc.alcohol_g ?? 0) + (entry.macros.alcohol_g ?? 0),
      }),
      emptyActuals()
    );

    const plan = get().todayPlan;
    const overages = plan ? detectMacroOverages({ ...plan, actuals }) : [];
    set({ actuals, overages });

    // Update plan actuals in DB
    if (plan) {
      supabase.from('meal_plans').update({ actuals }).eq('id', plan.id);
    }
  },
}));
