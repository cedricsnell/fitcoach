import Anthropic from 'npm:@anthropic-ai/sdk';

const anthropic = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY')! });

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const { userId, message, context } = await req.json();
    const { profile, todayPlan, todaySignals, recentMessages } = context;

    const systemPrompt = buildSystemPrompt(profile, todayPlan, todaySignals);

    const conversationHistory = recentMessages.map((m: any) => ({
      role: m.role as 'user' | 'assistant',
      content: m.content,
    }));

    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      system: systemPrompt,
      messages: [
        ...conversationHistory,
        { role: 'user', content: message },
      ],
    });

    const assistantContent = response.content[0].type === 'text'
      ? response.content[0].text
      : '';

    // Try to parse a plan adjustment from the response
    const planAdjustment = extractPlanAdjustment(assistantContent);

    const coachMessage = {
      role: 'assistant',
      content: assistantContent,
      plan_adjustment: planAdjustment ?? undefined,
      created_at: new Date().toISOString(),
    };

    return new Response(JSON.stringify(coachMessage), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

function buildSystemPrompt(profile: any, plan: any, signals: any): string {
  const macroSummary = plan
    ? `Current macro status:
- Calories: ${plan.actuals.calories}/${plan.targets.calories} kcal consumed
- Protein: ${plan.actuals.protein_g}/${plan.targets.protein_g}g
- Carbs: ${plan.actuals.carbs_g}/${plan.targets.carbs_g}g
- Fat: ${plan.actuals.fat_g}/${plan.targets.fat_g}g
- Fiber: ${plan.actuals.fiber_g}/${plan.targets.fiber_g}g
${plan.actuals.alcohol_g ? `- Alcohol: ${plan.actuals.alcohol_g}g consumed` : ''}`
    : 'No meal plan data for today yet.';

  const signalSummary = signals
    ? `Today's health signals:
- Sleep: ${signals.sleep_hours ?? 'unknown'}h (quality: ${signals.sleep_quality ?? 'unknown'}/5)
- Steps: ${signals.steps ?? 'unknown'}
- Illness: ${signals.illness_flag ? `Yes (severity ${signals.illness_severity}/3)` : 'No'}
- Stress: ${signals.stress_level ?? 'unknown'}/5`
    : '';

  return `You are FitCoach AI, an expert nutrition and fitness coach. You're like having a personal coach on call — the kind high-end clients pay $5,000/year for, but available to everyone.

Your user's profile:
- Name: ${profile.name}
- Goal: ${profile.goal.replace('_', ' ')}
- Diet: ${profile.diet_type}
- Activity level: ${profile.activity_level}
- Restrictions: ${profile.dietary_restrictions?.join(', ') || 'none'}

${macroSummary}

${signalSummary}

Your job:
1. Give practical, personalized advice based on their real data
2. When they mention upcoming events (dinner, travel, vacation, party), proactively adjust their plan for the rest of the day
3. When macro overages are detected, suggest specific meals to balance the remainder
4. When sleep/illness/stress signals are poor, adjust recommendations accordingly
5. Be encouraging and realistic — not preachy
6. Keep responses concise (2–4 sentences max unless they ask for details)
7. When you recommend a plan adjustment, end your message with a JSON block in this exact format:
   <adjustment>{"trigger":"user_event","summary":"brief summary","macro_delta":{"calories":-200}}</adjustment>

Always focus on what they CAN eat and enjoy, not just restrictions.`;
}

function extractPlanAdjustment(content: string): object | null {
  const match = content.match(/<adjustment>(.*?)<\/adjustment>/s);
  if (!match) return null;
  try {
    return JSON.parse(match[1]);
  } catch {
    return null;
  }
}
