import type { AIParser, AppSettings, Food, Nutrition, ParsedFood } from "../types";
import { nutritionForGrams } from "../utils/nutritionCalc";
import { loadData } from "../db/storage";

const catalogAliases: Record<string, { foodId: string; aliases: string[]; portion: number }> = {
  yogurt: { foodId: "yogurt", aliases: ["йогурт", "yogurt"], portion: 150 },
  drumstick: { foodId: "drumstick", aliases: ["голень", "голени", "голень курин", "бедро"], portion: 110 },
  chickenBreast: { foodId: "chicken-breast", aliases: ["куриная грудка", "грудка", "куриное филе", "курица"], portion: 150 },
  chickenHearts: { foodId: "chicken-hearts", aliases: ["сердеч", "сердца"], portion: 150 },
  egg: { foodId: "egg", aliases: ["яйцо", "яйца", "яиц"], portion: 60 },
  tuna: { foodId: "tuna", aliases: ["тунец"], portion: 120 },
  salmon: { foodId: "salmon", aliases: ["лосось", "семга", "сёмга"], portion: 150 },
  cottageCheese: { foodId: "cottage-cheese", aliases: ["творог"], portion: 150 },
  rice: { foodId: "rice", aliases: ["рис"], portion: 150 },
  buckwheat: { foodId: "buckwheat", aliases: ["гречка", "греч"], portion: 150 },
  granola: { foodId: "granola", aliases: ["гранола"], portion: 40 },
  oats: { foodId: "oats", aliases: ["овсян", "овсянка"], portion: 50 },
  bread: { foodId: "bread", aliases: ["хлеб"], portion: 35 },
  avocado: { foodId: "avocado", aliases: ["авокадо"], portion: 70 },
  oil: { foodId: "olive-oil", aliases: ["масло"], portion: 10 },
  mango: { foodId: "mango", aliases: ["манго"], portion: 200 },
  cucumber: { foodId: "cucumber", aliases: ["огурец", "огурца", "огурцов"], portion: 100 },
  tomato: { foodId: "tomato", aliases: ["помидор", "томаты", "томат"], portion: 120 },
  broccoli: { foodId: "broccoli", aliases: ["брокколи"], portion: 150 },
  spinach: { foodId: "spinach", aliases: ["шпинат"], portion: 50 },
  apple: { foodId: "apple", aliases: ["яблоко", "яблока", "яблок"], portion: 160 },
};

const amountInText = (text: string): number | undefined => {
  const match = text.match(/(\d+(?:[.,]\d+)?)\s*(г|гр|грамм|кг)\b/i);
  if (!match) return undefined;
  const amount = Number(match[1].replace(",", "."));
  return match[2].toLowerCase() === "кг" ? amount * 1000 : amount;
};

const mockParse = async (text: string): Promise<ParsedFood[]> => {
  await new Promise((resolve) => window.setTimeout(resolve, 450));
  const { foods } = loadData();
  const lower = text.toLowerCase();
  const parsed: ParsedFood[] = [];
  const segments = lower.split(/[,;]|\bи\b|\bплюс\b/);

  for (const item of Object.values(catalogAliases)) {
    const segment = segments.find((part) => item.aliases.some((candidate) => part.includes(candidate)));
    const alias = segment && item.aliases.find((candidate) => segment.includes(candidate));
    if (!segment || !alias) continue;
    const food = foods.find((candidate) => candidate.id === item.foodId);
    if (!food) continue;
    const amount = amountInText(segment) ?? item.portion;
    const countMatch = segment.match(/(?:^|\s)(\d+)\s*(?:целый|целая|целых|шт|штук|банка|банки|яйца?)?/);
    const count = countMatch ? Number(countMatch[1]) : 1;
    const grams = amount !== item.portion ? amount : item.portion * count;
    parsed.push({
      name: food.name,
      grams,
      nutrition: nutritionForGrams(food.per100g, grams),
    });
  }

  if (parsed.length === 0) {
    throw new Error("Не распознала продукты. Попробуйте назвать продукт из базы или укажите его вручную.");
  }
  return parsed;
};

const parseWithApi = async (
  text: string,
  apiKey: string,
  endpoint: string,
  model: string,
): Promise<ParsedFood[]> => {
  const { foods } = loadData();
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content: `Разбери сообщение о съеденной еде на продукты. Для каждого верни примерный съедобный вес в граммах и КБЖУ всего указанного количества. Верни JSON-объект вида {"items":[{"name":"название","grams":150,"nutrition":{"calories":120,"protein":20,"fat":3,"carbs":4}}]}. Числа должны быть неотрицательными. Доступный справочник (на 100 г): ${JSON.stringify(foods.map((food) => ({ name: food.name, per100g: food.per100g })))}. Не добавляй рекомендации и не выдумывай отдельные ингредиенты блюда, которых нет в сообщении.`,
        },
        { role: "user", content: text },
      ],
      response_format: { type: "json_object" },
    }),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Ошибка API (${response.status}): ${detail.slice(0, 240)}`);
  }
  const payload: unknown = await response.json();
  const content = (payload as { choices?: Array<{ message?: { content?: string } }> }).choices?.[0]?.message?.content;
  if (!content) throw new Error("API вернул пустой ответ. Проверьте модель и endpoint.");
  const decoded: unknown = JSON.parse(content);
  const list = Array.isArray(decoded) ? decoded : (decoded as { items?: unknown }).items;
  if (!Array.isArray(list)) throw new Error("Не удалось прочитать список продуктов из ответа API.");
  return list.map((item) => {
    const food = item as Partial<ParsedFood>;
    if (!food.name || !Number.isFinite(food.grams) || !food.nutrition) {
      throw new Error("API вернул продукт в неизвестном формате.");
    }
    return {
      name: food.name,
      grams: Math.max(1, Math.round(food.grams as number)),
      nutrition: {
        calories: Number(food.nutrition.calories) || 0,
        protein: Number(food.nutrition.protein) || 0,
        fat: Number(food.nutrition.fat) || 0,
        carbs: Number(food.nutrition.carbs) || 0,
      },
    };
  });
};

export const aiParser: AIParser = {
  parseMealText: (text, apiKey, endpoint, model) =>
    apiKey.trim() ? parseWithApi(text, apiKey.trim(), endpoint.trim(), model.trim()) : mockParse(text),
};

const mockRecommendation = (remaining: Nutrition, allFoods: Food[]): string => {
  if (remaining.calories < 100) {
    return "На сегодня уже достаточно — можно спокойно завершить день. Если захочется перекусить, выбери что-то лёгкое из того, что есть.";
  }
  const availableFoods = allFoods.filter((food) => food.available);
  if (availableFoods.length === 0) return "В корзине нет продуктов, отмеченных как «в наличии». Отметь то, что есть дома, и я подберу вариант.";
  if (remaining.protein <= 0) {
    return `Белка на сегодня уже достаточно. Можно выбрать лёгкие овощи из корзины или завершить день без попытки «компенсировать» съеденное.`;
  }
  const proteinFoods = availableFoods
    .filter((food) => food.per100g.protein >= 10)
    .sort((a, b) => b.per100g.protein / Math.max(b.per100g.calories, 1) - a.per100g.protein / Math.max(a.per100g.calories, 1));
  if (proteinFoods.length === 0) return "В корзине пока нет доступных источников белка. Отметь продукты, которые есть дома, и я подберу вариант.";
  const fits = (food: Food, grams: number) => {
    const amount = nutritionForGrams(food.per100g, grams);
    return (remaining.calories <= 0 || amount.calories <= remaining.calories)
      && (remaining.fat <= 0 || amount.fat <= remaining.fat)
      && (remaining.carbs <= 0 || amount.carbs <= remaining.carbs);
  };
  const proteinFood = proteinFoods.find((food) => fits(food, 100));
  if (!proteinFood) {
    return "Похоже, часть дневных ориентиров уже достигнута. Не нужно это компенсировать — можно спокойно выбрать еду по голоду или завершить день.";
  }
  const gramsForProtein = Math.round((remaining.protein * 0.75 * 100) / proteinFood.per100g.protein / 10) * 10;
  const grams = Array.from({ length: 16 }, (_, index) => 200 - index * 10)
    .find((amount) => amount <= Math.max(50, gramsForProtein) && fits(proteinFood, amount)) ?? 50;
  const mainNutrition = nutritionForGrams(proteinFood.per100g, grams);
  const sides = availableFoods.filter((food) => food.category === "produce" && food.id !== proteinFood.id);
  const side = sides.find((food) => {
    const serving = nutritionForGrams(food.per100g, 100);
    return remaining.calories - mainNutrition.calories >= serving.calories
      && remaining.fat - mainNutrition.fat >= serving.fat
      && remaining.carbs - mainNutrition.carbs >= serving.carbs;
  });
  const sideNutrition = side ? nutritionForGrams(side.per100g, 100) : { calories: 0, protein: 0, fat: 0, carbs: 0 };
  const sideText = side ? ` и 100 г ${side.name.toLowerCase()}` : "";
  const total = {
    calories: mainNutrition.calories + sideNutrition.calories,
    protein: mainNutrition.protein + sideNutrition.protein,
    fat: mainNutrition.fat + sideNutrition.fat,
    carbs: mainNutrition.carbs + sideNutrition.carbs,
  };
  return `На ужин можно выбрать ${grams} г ${proteinFood.name.toLowerCase()}${sideText}. Получится примерно ${total.calories} ккал · Б ${total.protein} г · Ж ${total.fat} г · У ${total.carbs} г. Порция рассчитана по оставшимся ориентирам и продуктам из корзины.`;
};

export const generateRecommendation = async (
  remaining: Nutrition,
  foods: Food[],
  settings: AppSettings,
): Promise<string> => {
  if (!foods.some((food) => food.available)) return mockRecommendation(remaining, foods);
  const apiKey = settings.apiKey.trim();
  if (!apiKey) return mockRecommendation(remaining, foods);

  const availableFoods = foods.filter((food) => food.available);
  const response = await fetch(settings.apiEndpoint.trim(), {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: settings.model.trim(),
      temperature: 0.4,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `Ты бережный помощник по питанию. Составь короткую поддерживающую идею для оставшейся еды. Предлагай только продукты, перечисленные в доступной корзине, не придумывай другие. Постарайся не превышать оставшиеся ккал, белки, жиры и углеводы; если какой-то показатель отрицательный, не стыди и не предлагай «компенсировать» его голодом или ограничениями. Верни JSON {"recommendation":"текст на русском"}. Доступная корзина: ${JSON.stringify(availableFoods.map(({ name, per100g }) => ({ name, per100g })))}.`,
        },
        { role: "user", content: `Остаток ориентиров: ${JSON.stringify(remaining)}. Подбери идею на оставшийся день.` },
      ],
    }),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Не удалось получить рекомендацию от API (${response.status}): ${detail.slice(0, 240)}`);
  }
  const payload: unknown = await response.json();
  const content = (payload as { choices?: Array<{ message?: { content?: string } }> }).choices?.[0]?.message?.content;
  if (!content) throw new Error("API не вернул рекомендацию. Проверьте endpoint и модель.");
  const decoded: unknown = JSON.parse(content);
  const recommendation = (decoded as { recommendation?: unknown }).recommendation;
  if (typeof recommendation !== "string" || !recommendation.trim()) {
    throw new Error("API вернул рекомендацию в неизвестном формате.");
  }
  return recommendation.trim();
};
