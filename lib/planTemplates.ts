import { supabase } from './supabase';
import type { MealPlan, MealIngredient } from '@/types';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface PlanTemplate {
  id: string;
  user_id: string;
  name: string;
  tag?: string;            // e.g. "Recomp", "Cut", "Bulk"
  meals: MealPlan['meals'];
  targets: MealPlan['targets'];
  meal_count: number;
  saved_at: string;
}

export interface GroceryCategory {
  category: string;
  items: GroceryItem[];
}

export interface GroceryItem {
  name: string;
  total_g: number;
  notes?: string;          // e.g. "raw weight"
}

// ── CRUD ──────────────────────────────────────────────────────────────────────

/** Save the current day's meal plan as a named template. */
export async function savePlanTemplate(
  userId: string,
  plan: MealPlan,
  name: string,
  tag?: string,
): Promise<PlanTemplate> {
  const template: Omit<PlanTemplate, 'id'> = {
    user_id: userId,
    name: name.trim(),
    tag: tag?.trim() || undefined,
    meals: plan.meals,
    targets: plan.targets,
    meal_count: plan.meals.length,
    saved_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('plan_templates')
    .insert(template)
    .select()
    .single();

  if (error) throw new Error(`Failed to save template: ${error.message}`);
  return data as PlanTemplate;
}

/** Load all templates for the current user, newest first. */
export async function loadPlanTemplates(userId: string): Promise<PlanTemplate[]> {
  const { data, error } = await supabase
    .from('plan_templates')
    .select('*')
    .eq('user_id', userId)
    .order('saved_at', { ascending: false });

  if (error) throw new Error(`Failed to load templates: ${error.message}`);
  return (data ?? []) as PlanTemplate[];
}

/** Delete a saved template. */
export async function deletePlanTemplate(templateId: string): Promise<void> {
  const { error } = await supabase
    .from('plan_templates')
    .delete()
    .eq('id', templateId);

  if (error) throw new Error(`Failed to delete template: ${error.message}`);
}

// ── Grocery list ──────────────────────────────────────────────────────────────

/** Aggregate all ingredients from a template into a categorised grocery list.
 *
 *  Duplicate food names are summed across all meals. Items are grouped into
 *  broad categories using a keyword-based heuristic.
 */
export function generateGroceryList(template: PlanTemplate): GroceryCategory[] {
  // 1. Flatten all ingredients across all meals
  const allIngredients: MealIngredient[] = template.meals.flatMap((m) => m.ingredients ?? []);

  // 2. Aggregate by food name (case-insensitive)
  const aggregated = new Map<string, number>();
  for (const ing of allIngredients) {
    const key = ing.food_name.toLowerCase();
    aggregated.set(key, (aggregated.get(key) ?? 0) + ing.quantity_g);
  }

  // 3. Build a flat list of items with display names
  const flat: (GroceryItem & { rawName: string })[] = [];
  for (const [key, total_g] of aggregated.entries()) {
    // Restore proper capitalisation from the first ingredient that matched
    const displayName =
      allIngredients.find((i) => i.food_name.toLowerCase() === key)?.food_name ?? key;
    flat.push({ rawName: key, name: displayName, total_g: Math.round(total_g) });
  }

  // 4. Categorise
  const categories = new Map<string, GroceryItem[]>();

  for (const item of flat) {
    const cat = classifyIngredient(item.rawName);
    if (!categories.has(cat)) categories.set(cat, []);
    categories.get(cat)!.push({ name: item.name, total_g: item.total_g, notes: 'raw weight' });
  }

  // 5. Sort categories in a natural shopping-aisle order
  const order = [
    'Proteins & Meat',
    'Fish & Seafood',
    'Dairy & Eggs',
    'Grains & Carbs',
    'Vegetables',
    'Fruit',
    'Fats & Oils',
    'Condiments & Sauces',
    'Supplements',
    'Other',
  ];

  const sorted: GroceryCategory[] = [];
  for (const cat of order) {
    if (categories.has(cat)) {
      const items = categories.get(cat)!.sort((a, b) => a.name.localeCompare(b.name));
      sorted.push({ category: cat, items });
    }
  }

  return sorted;
}

/** Format a grocery list as a shareable plain-text string. */
export function groceryListToText(list: GroceryCategory[]): string {
  const lines: string[] = ['GROCERY LIST\n'];
  for (const cat of list) {
    lines.push(`── ${cat.category} ──`);
    for (const item of cat.items) {
      const qty = item.total_g >= 1000
        ? `${(item.total_g / 1000).toFixed(2)} kg`
        : `${item.total_g} g`;
      lines.push(`  • ${item.name}  (${qty})`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

// ── Classifier ────────────────────────────────────────────────────────────────

function classifyIngredient(name: string): string {
  const n = name.toLowerCase();

  if (/chicken|turkey|beef|bison|pork|venison|lamb|ground|steak/.test(n))
    return 'Proteins & Meat';
  if (/salmon|tuna|cod|tilapia|shrimp|halibut|fish|crab|lobster|scallop/.test(n))
    return 'Fish & Seafood';
  if (/egg|yogurt|cheese|cottage|milk|cream|whey|casein|kefir/.test(n))
    return 'Dairy & Eggs';
  if (/rice|oat|quinoa|potato|sweet potato|bread|pasta|flour|grain|lentil|bean|chickpea/.test(n))
    return 'Grains & Carbs';
  if (/spinach|arugula|kale|broccoli|zucchini|okra|cabbage|lettuce|cucumber|celery|asparagus|cauliflower|pepper|onion|garlic|tomato|mushroom|carrot|peas/.test(n))
    return 'Vegetables';
  if (/blueberr|raspberr|strawberr|watermelon|banana|apple|mango|pineapple|berry|fruit/.test(n))
    return 'Fruit';
  if (/avocado|olive oil|coconut oil|almond|walnut|pecan|nut butter|flax|chia|hemp seed/.test(n))
    return 'Fats & Oils';
  if (/soy sauce|coconut amino|mustard|mayo|vinegar|hot sauce|pickle|seasoning|salt|pepper|garlic powder|paprika|ginger/.test(n))
    return 'Condiments & Sauces';
  if (/protein powder|creatine|supplement|vitamin|mineral|collagen/.test(n))
    return 'Supplements';

  return 'Other';
}
