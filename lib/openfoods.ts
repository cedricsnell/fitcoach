import type { Food } from '@/types';

const BASE_URL = 'https://world.openfoodfacts.org';

interface OFFProduct {
  code: string;
  product_name?: string;
  brands?: string;
  nutriments?: {
    'energy-kcal_100g'?: number;
    'proteins_100g'?: number;
    'carbohydrates_100g'?: number;
    'fat_100g'?: number;
    'fiber_100g'?: number;
    'alcohol_100g'?: number;
  };
  serving_size?: string;
  serving_quantity?: number;
}

function mapOFFProduct(p: OFFProduct): Food | null {
  const n = p.nutriments;
  if (!p.product_name || !n) return null;

  return {
    id: p.code,
    name: p.product_name,
    brand: p.brands,
    serving_size_g: p.serving_quantity ?? 100,
    serving_description: p.serving_size ?? '100g',
    calories_per_100g: n['energy-kcal_100g'] ?? 0,
    protein_per_100g: n['proteins_100g'] ?? 0,
    carbs_per_100g: n['carbohydrates_100g'] ?? 0,
    fat_per_100g: n['fat_100g'] ?? 0,
    fiber_per_100g: n['fiber_100g'] ?? 0,
    alcohol_per_100g: n['alcohol_100g'],
    barcode: p.code,
    source: 'openfoodfacts',
  };
}

export async function searchFoods(query: string, page = 1): Promise<Food[]> {
  const url = `${BASE_URL}/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page=${page}&page_size=20&fields=code,product_name,brands,nutriments,serving_size,serving_quantity`;

  const res = await fetch(url);
  if (!res.ok) throw new Error('Food search failed');

  const data = await res.json();
  return (data.products ?? [])
    .map(mapOFFProduct)
    .filter((f: Food | null): f is Food => f !== null);
}

export async function getFoodByBarcode(barcode: string): Promise<Food | null> {
  const url = `${BASE_URL}/api/v0/product/${barcode}.json`;

  const res = await fetch(url);
  if (!res.ok) return null;

  const data = await res.json();
  if (data.status !== 1 || !data.product) return null;

  return mapOFFProduct({ ...data.product, code: barcode });
}

export function calcMacrosForServing(food: Food, serving_g: number) {
  const ratio = serving_g / 100;
  return {
    calories: Math.round(food.calories_per_100g * ratio),
    protein_g: Math.round(food.protein_per_100g * ratio * 10) / 10,
    carbs_g: Math.round(food.carbs_per_100g * ratio * 10) / 10,
    fat_g: Math.round(food.fat_per_100g * ratio * 10) / 10,
    fiber_g: Math.round((food.fiber_per_100g ?? 0) * ratio * 10) / 10,
    alcohol_g: food.alcohol_per_100g ? Math.round(food.alcohol_per_100g * ratio * 10) / 10 : undefined,
  };
}
