import type { BodyMetric, RenphoData } from '@/types';

// Renpho has no public API. We support CSV import from the Renpho app export.
// The CSV format: Date,Time,Weight(kg),BMI,Body Fat(%),Fat-free Body Weight(kg),
//                 Subcutaneous Fat(%),Visceral Fat,Body Water(%),Skeletal Muscle(%),
//                 Muscle Mass(kg),Bone Mass(kg),Protein(%),BMR(kcal),Metabolic Age

export function parseRenphoCSV(csvContent: string): RenphoData[] {
  const lines = csvContent.trim().split('\n');
  if (lines.length < 2) return [];

  // Skip header row
  return lines.slice(1).map((line) => {
    const cols = line.split(',');
    return {
      date: cols[0]?.trim() ?? '',
      weight_kg: parseFloat(cols[2] ?? '0'),
      bmi: parseFloat(cols[3] ?? '0'),
      body_fat_pct: parseFloat(cols[4] ?? '0'),
      muscle_mass_kg: parseFloat(cols[10] ?? '0'),
      bmr: parseFloat(cols[13] ?? '0'),
    };
  }).filter((r) => r.date && !isNaN(r.weight_kg));
}

export function renphoToBodyMetric(data: RenphoData, userId: string): Omit<BodyMetric, 'id'> {
  return {
    user_id: userId,
    recorded_at: new Date(data.date).toISOString(),
    weight_kg: data.weight_kg,
    body_fat_pct: data.body_fat_pct,
    muscle_mass_kg: data.muscle_mass_kg,
    bmi: data.bmi,
    source: 'renpho',
  };
}
