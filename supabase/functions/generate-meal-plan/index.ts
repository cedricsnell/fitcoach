import Anthropic from 'npm:@anthropic-ai/sdk';
import { format } from 'npm:date-fns';

const anthropic = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY')! });

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const { profile, targets, date } = await req.json();

    const prompt = buildMealPlanPrompt(profile, targets, date);

    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 2048,
      system: `You are a professional nutritionist and meal planning expert.
Generate practical, delicious meal plans that hit exact macro targets.
Always respond with valid JSON only — no markdown, no explanation outside the JSON.`,
      messages: [{ role: 'user', content: prompt }],
    });

    const raw = response.content[0].type === 'text' ? response.content[0].text : '{}';
    let mealsData: any;

    try {
      mealsData = JSON.parse(raw);
    } catch {
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      mealsData = jsonMatch ? JSON.parse(jsonMatch[0]) : { meals: [] };
    }

    const mealPlan = {
      date,
      meals: mealsData.meals ?? [],
      targets,
      actuals: { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0, alcohol_g: 0 },
      remaining: { ...targets },
      generated_at: new Date().toISOString(),
      last_adjusted_at: new Date().toISOString(),
    };

    return new Response(JSON.stringify(mealPlan), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

function buildMealPlanPrompt(profile: any, targets: any, date: string): string {
  const dayOfWeek = format(new Date(date), 'EEEE');

  return `Create a ${profile.meals_per_day}-meal plan for ${dayOfWeek} that hits these exact targets:
- Calories: ${targets.calories} kcal
- Protein: ${targets.protein_g}g
- Carbs: ${targets.carbs_g}g
- Fat: ${targets.fat_g}g
- Fiber: ${targets.fiber_g}g

User profile:
- Diet type: ${profile.diet_type}
- Restrictions: ${profile.dietary_restrictions?.join(', ') || 'none'}
- Goal: ${profile.goal}

Return ONLY this JSON structure:
{
  "meals": [
    {
      "id": "uuid-string",
      "name": "Meal name",
      "slot": "breakfast",
      "description": "Brief description",
      "ingredients": [
        {
          "food_id": "off-or-custom-id",
          "food_name": "Ingredient name",
          "quantity_g": 150,
          "macros": {"calories": 200, "protein_g": 20, "carbs_g": 10, "fat_g": 5, "fiber_g": 2}
        }
      ],
      "macros": {"calories": 450, "protein_g": 40, "carbs_g": 35, "fat_g": 12, "fiber_g": 5},
      "prep_minutes": 10,
      "is_completed": false,
      "is_swapped": false
    }
  ]
}

Meal slots available: breakfast, morning_snack, lunch, afternoon_snack, dinner, evening_snack.
Include exactly ${profile.meals_per_day} meals. Make meals realistic and easy to prepare.
Distribute macros sensibly across the day (larger meals for lunch/dinner).`;
}
