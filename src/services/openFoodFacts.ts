import type { FoodCategory, Nutrition } from "../types";

export type OpenFoodFactsProduct = {
  name: string;
  brand: string;
  category: FoodCategory;
  per100g: Nutrition;
};

type SearchPayload = {
  products?: unknown[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const numberValue = (value: unknown): number => {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "string") {
    const parsed = Number(value.replace(",", "."));
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
};

const inferCategory = (name: string): FoodCategory => {
  const text = name.toLowerCase();
  if (/(масло|авокадо|орех|семеч|миндал|фундук|арахис|сливки)/u.test(text)) return "fats";
  if (/(йогурт|творог|сыр|молоко|куриц|рыб|тунц|лосос|яйц|мяс|говяд|свин|yogurt|yoghurt|iaurt|โยเกิร์ต|นม)/u.test(text)) return "protein";
  if (/(фрукт|яблок|банан|манго|ягод|овощ|огур|помидор|тома|капуст|морков|броккол|шпина)/u.test(text)) return "produce";
  return "carbs";
};

export const searchOpenFoodFacts = async (query: string): Promise<OpenFoodFactsProduct[]> => {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const params = new URLSearchParams({
    search_terms: trimmed,
    search_simple: "1",
    action: "process",
    json: "1",
    page_size: "8",
    lc: "ru",
    cc: "ru",
  });
  let payload: SearchPayload | undefined;
  let lastError: unknown;
  for (const host of ["world.openfoodfacts.org", "world.openfoodfacts.net"]) {
    try {
      const response = await fetch(`https://${host}/cgi/search.pl?${params}`);
      if (!response.ok) {
        lastError = new Error(`Open Food Facts вернул статус ${response.status}.`);
        continue;
      }
      payload = await response.json() as SearchPayload;
      break;
    } catch (cause) {
      lastError = cause;
    }
  }
  if (!payload) throw new Error(lastError instanceof Error ? lastError.message : "Не удалось подключиться к Open Food Facts.");
  if (!Array.isArray(payload.products)) return [];

  return payload.products
    .filter(isRecord)
    .flatMap((product): OpenFoodFactsProduct[] => {
      const name = typeof product.product_name_ru === "string" && product.product_name_ru.trim()
        ? product.product_name_ru.trim()
        : typeof product.product_name === "string" ? product.product_name.trim() : "";
      if (!name) return [];

      const nutriments = isRecord(product.nutriments) ? product.nutriments : {};
      const brand = typeof product.brands === "string" ? product.brands.split(",")[0].trim() : "";
      const calories = numberValue(nutriments["energy-kcal_100g"] ?? nutriments["energy-kcal"]);
      const protein = numberValue(nutriments.proteins_100g);
      const fat = numberValue(nutriments.fat_100g);
      const carbs = numberValue(nutriments.carbohydrates_100g);
      return [{
        name,
        brand,
        category: inferCategory(`${name} ${brand}`),
        per100g: { calories, protein, fat, carbs },
      }];
    })
    .filter((product) => product.per100g.calories > 0 || product.per100g.protein > 0 || product.per100g.fat > 0 || product.per100g.carbs > 0);
};
