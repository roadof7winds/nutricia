import type {
  AIParser,
  AnalyzedFood,
  Food,
  MealAnalysis,
  MealAnalysisInput,
  Nutrition,
  RemainingPlan,
  SuggestedFood,
} from "../types";
import { loadData } from "../db/storage";
import { nutritionForGrams } from "../utils/nutritionCalc";

const catalogAliases: Record<string, { foodId: string; aliases: string[]; portion: number }> = {
  yogurt: { foodId: "yogurt", aliases: ["йогурт", "yogurt"], portion: 150 },
  drumstick: { foodId: "drumstick", aliases: ["голень", "голени", "бедро"], portion: 90 },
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
  mango: { foodId: "mango", aliases: ["манго"], portion: 220 },
  cucumber: { foodId: "cucumber", aliases: ["огурец", "огурца", "огурцов"], portion: 100 },
  tomato: { foodId: "tomato", aliases: ["помидор", "томаты", "томат"], portion: 120 },
  broccoli: { foodId: "broccoli", aliases: ["брокколи"], portion: 150 },
  spinach: { foodId: "spinach", aliases: ["шпинат"], portion: 50 },
  apple: { foodId: "apple", aliases: ["яблоко", "яблока", "яблок"], portion: 160 },
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const round1 = (value: number): number => Math.round(value * 10) / 10;

const roundNutrition = (nutrition: Nutrition): Nutrition => ({
  calories: Math.round(nutrition.calories),
  protein: round1(nutrition.protein),
  fat: round1(nutrition.fat),
  carbs: round1(nutrition.carbs),
});

const addNutrition = (left: Nutrition, right: Nutrition): Nutrition =>
  roundNutrition({
    calories: left.calories + right.calories,
    protein: left.protein + right.protein,
    fat: left.fat + right.fat,
    carbs: left.carbs + right.carbs,
  });

const sumAnalyzed = (items: AnalyzedFood[]): Nutrition =>
  items.reduce((total, item) => addNutrition(total, item.nutrition), { calories: 0, protein: 0, fat: 0, carbs: 0 });

const macroPayload = (nutrition: Nutrition) => ({
  kcal: nutrition.calories,
  protein: nutrition.protein,
  fat: nutrition.fat,
  carbs: nutrition.carbs,
});

const readMacros = (value: unknown, allowNegative = false): Nutrition => {
  if (!isRecord(value)) throw new Error("В ответе API отсутствует объект КБЖУ.");
  const keys = ["kcal", "protein", "fat", "carbs"] as const;
  const values = keys.map((key) => value[key]);
  if (values.some((item) => typeof item !== "number" || !Number.isFinite(item))) {
    throw new Error("API вернул КБЖУ в неизвестном формате.");
  }
  const [calories, protein, fat, carbs] = values as number[];
  if (!allowNegative && [calories, protein, fat, carbs].some((item) => item < 0)) {
    throw new Error("API вернул отрицательные значения КБЖУ для продукта.");
  }
  return roundNutrition({ calories, protein, fat, carbs });
};

const amountInText = (text: string): number | undefined => {
  const match = text.match(/(\d+(?:[.,]\d+)?)\s*(кг|грамм(?:а|ов)?|гр|г)(?=\s|$|[,;])/iu);
  if (!match) return undefined;
  const amount = Number(match[1].replace(",", "."));
  return match[2].toLowerCase() === "кг" ? amount * 1000 : amount;
};

const countInText = (text: string): number => {
  const explicit = text.match(/(\d+(?:[.,]\d+)?)\s*(?:цел(?:ая|ое|ый|ых)|шт\.?|штук(?:а|и|)?|бан(?:ка|ки|очек)?|я(?:йц(?:о|а|ей)|ица))/iu);
  if (explicit) return Math.max(0.5, Number(explicit[1].replace(",", ".")));

  const firstNumber = text.match(/(?:^|\s)(\d+(?:[.,]\d+)?)\s*(?=[а-яё]|$)/iu);
  return firstNumber ? Math.max(0.5, Number(firstNumber[1].replace(",", "."))) : 1;
};

const makeDishEstimate = (segment: string): AnalyzedFood | undefined => {
  if (/(?:^|[^а-яё])(?:бутерброд|сэндвич)[а-яё]*(?:$|[^а-яё])/iu.test(segment)) {
    const grams = amountInText(segment) ?? 70;
    return {
      name: "Бутерброд (базовая оценка)",
      grams,
      nutrition: nutritionForGrams({ calories: 271, protein: 12, fat: 10, carbs: 34 }, grams),
      confidence: "low",
      assumption: `${grams} г; базовый вариант: хлеб с тонким слоем сыра, состав может заметно отличаться.`,
    };
  }
  if (/(?:^|[^а-яё])(?:суп|супа|супом|супе|супы|супу)(?:$|[^а-яё])/iu.test(segment)) {
    const grams = amountInText(segment) ?? 300;
    return {
      name: "Суп (базовая оценка)",
      grams,
      nutrition: nutritionForGrams({ calories: 50, protein: 2.7, fat: 1.7, carbs: 6 }, grams),
      confidence: "low",
      assumption: `${grams} г; условная овощная/куриная порция, рецепт и жирность неизвестны.`,
    };
  }
  return undefined;
};

const findFoodForSegment = (segment: string, foods: Food[]): Food | undefined => {
  const normalizedSegment = segment
    .toLowerCase()
    .replace(/\d+(?:[.,]\d+)?\s*(?:кг|грамм(?:а|ов)?|гр|г|шт\.?|штук(?:а|и)?|бан(?:ка|ки|очек)?|цел(?:ый|ая|ые|ых))?/iu, "")
    .replace(/[^a-zа-яё0-9]+/giu, " ")
    .trim();
  if (!normalizedSegment) return undefined;

  const segmentWords = normalizedSegment.split(/\s+/).filter((word) => word.length >= 3);
  return foods
    .map((food) => {
      const name = food.name.toLowerCase();
      let score = 0;
      if (name === normalizedSegment) score = 100;
      else if (normalizedSegment.includes(name) || name.includes(normalizedSegment)) score = 80;
      else {
        const nameWords = name.replace(/[^a-zа-яё0-9]+/giu, " ").split(/\s+/);
        score = nameWords.filter((word) => word.length >= 3 && segmentWords.includes(word)).length * 20;
        if (segmentWords.some((word) => nameWords.some((nameWord) => nameWord.startsWith(word) || word.startsWith(nameWord)))) {
          score += 10;
        }
      }
      return { food, score };
    })
    .filter((match) => match.score > 0)
    .sort((left, right) => right.score - left.score)[0]?.food;
};

const mockParseItems = async (text: string): Promise<AnalyzedFood[]> => {
  await new Promise((resolve) => window.setTimeout(resolve, 350));
  const foods = loadData().foods;
  const segments = text.toLowerCase().split(/;\s*|\s*,\s+(?=[а-яёa-z])|\sи\s|\sплюс\s/iu).map((part) => part.trim()).filter(Boolean);
  const parsed: AnalyzedFood[] = [];

  for (const segment of segments) {
    const dishEstimate = makeDishEstimate(segment);
    if (dishEstimate) {
      parsed.push(dishEstimate);
      continue;
    }

    const catalogMatch = Object.values(catalogAliases).find((item) =>
      item.aliases.some((alias) => segment.includes(alias)),
    );
    const food = catalogMatch
      ? foods.find((candidate) => candidate.id === catalogMatch.foodId)
      : findFoodForSegment(segment, foods);
    if (!food) continue;

    const explicitGrams = amountInText(segment);
    const count = countInText(segment);
    const grams = Math.max(1, Math.round(explicitGrams ?? (catalogMatch ? catalogMatch.portion * count : 100 * count)));
    let nutrition = nutritionForGrams(food.per100g, grams);
    const isFriedDrumstick = food.id === "drumstick" && /жарен/iu.test(segment);
    if (isFriedDrumstick) {
      nutrition = { ...nutrition, calories: nutrition.calories + 27, fat: round1(nutrition.fat + 3) };
    }

    const assumption = explicitGrams
      ? `Вес ${grams} г указан в тексте; пищевая ценность оценена по справочнику.`
      : food.id === "mango"
        ? `~${grams} г мякоти среднего манго без косточки и кожуры.`
        : food.id === "yogurt"
          ? `${count === 1 ? "Одна стандартная баночка" : `${count} стандартные баночки`}, примерно ${grams} г.`
          : food.id === "drumstick"
            ? `~${grams} г готовой съедобной части без кости${isFriedDrumstick ? "; учтено около 3 г масла для жарки" : ""}.`
            : `Типичная порция: примерно ${grams} г; точный вес не указан.`;
    parsed.push({
      name: food.name,
      grams,
      nutrition: roundNutrition(nutrition),
      confidence: explicitGrams ? "high" : "medium",
      assumption,
    });
  }

  if (parsed.length === 0) {
    throw new Error("Не удалось распознать продукты. Назови продукт из корзины или добавь его в дневник вручную.");
  }
  return parsed;
};

const makeMockPlan = (remaining: Nutrition, allFoods: Food[]): RemainingPlan => {
  const available = allFoods.filter((food) => food.available);
  if (available.length === 0) {
    return { message: "В корзине нет продуктов, отмеченных как «в наличии». Отметь то, что есть дома, и я подберу вариант.", suggested_items: [] };
  }
  if (remaining.calories < 100) {
    return { message: "На сегодня уже достаточно — можно спокойно завершить день. Не нужно компенсировать еду ограничениями.", suggested_items: [] };
  }

  const fits = (food: Food, grams: number) => {
    const amount = nutritionForGrams(food.per100g, grams);
    return (remaining.calories <= 0 || amount.calories <= remaining.calories)
      && (remaining.fat <= 0 || amount.fat <= remaining.fat)
      && (remaining.carbs <= 0 || amount.carbs <= remaining.carbs);
  };

  if (remaining.protein <= 0) {
    const produce = available.find((food) => food.category === "produce" && fits(food, 100));
    const suggested_items = produce ? [{
      product_name: produce.name,
      recommended_weight_g: 100,
      nutrition: nutritionForGrams(produce.per100g, 100),
    }] : [];
    return {
      message: "Белка на сегодня уже достаточно. Если захочется поесть, можно выбрать лёгкие овощи из корзины или ориентироваться на голод.",
      suggested_items,
    };
  }

  const proteinFoods = available
    .filter((food) => food.per100g.protein >= 10)
    .sort((a, b) => b.per100g.protein / Math.max(b.per100g.calories, 1) - a.per100g.protein / Math.max(a.per100g.calories, 1));
  const proteinFood = proteinFoods.find((food) => fits(food, 50));
  if (!proteinFood) {
    return {
      message: "Среди продуктов в корзине не нашлось порции белка, которая укладывается в оставшиеся ориентиры. Можно выбрать по аппетиту то, что есть дома, без попыток компенсировать цифры.",
      suggested_items: [],
    };
  }

  const desiredGrams = Math.min(200, Math.max(50, Math.round((remaining.protein * 0.75 * 100) / proteinFood.per100g.protein / 10) * 10));
  const grams = Array.from({ length: 16 }, (_, index) => 200 - index * 10)
    .find((amount) => amount <= desiredGrams && fits(proteinFood, amount)) ?? 50;
  const mainNutrition = nutritionForGrams(proteinFood.per100g, grams);
  const suggestedItems: SuggestedFood[] = [{
    product_name: proteinFood.name,
    recommended_weight_g: grams,
    nutrition: mainNutrition,
  }];
  const side = available.find((food) => {
    if (food.category !== "produce" || food.id === proteinFood.id) return false;
    const serving = nutritionForGrams(food.per100g, 100);
    return remaining.calories - mainNutrition.calories >= serving.calories
      && remaining.fat - mainNutrition.fat >= serving.fat
      && remaining.carbs - mainNutrition.carbs >= serving.carbs;
  });
  if (side) {
    suggestedItems.push({
      product_name: side.name,
      recommended_weight_g: 100,
      nutrition: nutritionForGrams(side.per100g, 100),
    });
  }

  const combined = suggestedItems.reduce((sum, item) => ({
    calories: sum.calories + item.nutrition.calories,
    protein: round1(sum.protein + item.nutrition.protein),
    fat: round1(sum.fat + item.nutrition.fat),
    carbs: round1(sum.carbs + item.nutrition.carbs),
  }), { calories: 0, protein: 0, fat: 0, carbs: 0 });
  const list = suggestedItems.map((item) => `${item.recommended_weight_g} г ${item.product_name.toLowerCase()}`).join(" и ");
  return {
    message: `Из того, что есть в корзине, подойдёт ${list}. Это около ${combined.calories} ккал, Б ${combined.protein} г, Ж ${combined.fat} г и У ${combined.carbs} г; порция соотнесена с оставшимися ориентирами.`,
    suggested_items: suggestedItems,
  };
};

const computeAnalysis = (
  parsedItems: AnalyzedFood[],
  targetMacros: Nutrition,
  alreadyEaten: Nutrition,
  plan: RemainingPlan,
): MealAnalysis => {
  const mealTotals = sumAnalyzed(parsedItems);
  const eatenAfterMeal = addNutrition(alreadyEaten, mealTotals);
  const remaining = {
    calories: Math.round(targetMacros.calories - eatenAfterMeal.calories),
    protein: round1(targetMacros.protein - eatenAfterMeal.protein),
    fat: round1(targetMacros.fat - eatenAfterMeal.fat),
    carbs: round1(targetMacros.carbs - eatenAfterMeal.carbs),
  };
  return {
    parsed_items: parsedItems,
    meal_totals: mealTotals,
    remaining_after_meal: remaining,
    remaining_plan: plan,
  };
};

const mockAnalyzeMeal = async (input: MealAnalysisInput): Promise<MealAnalysis> => {
  const parsedItems = await mockParseItems(input.text);
  const mealTotals = sumAnalyzed(parsedItems);
  const remaining = {
    calories: Math.round(input.targets.calories - input.consumed.calories - mealTotals.calories),
    protein: round1(input.targets.protein - input.consumed.protein - mealTotals.protein),
    fat: round1(input.targets.fat - input.consumed.fat - mealTotals.fat),
    carbs: round1(input.targets.carbs - input.consumed.carbs - mealTotals.carbs),
  };
  return computeAnalysis(parsedItems, input.targets, input.consumed, makeMockPlan(remaining, input.availableProducts));
};

const extractContent = (payload: unknown): string => {
  if (!isRecord(payload) || !Array.isArray(payload.choices)) throw new Error("API вернул ответ в неизвестном формате.");
  const choice = payload.choices[0];
  if (!isRecord(choice) || !isRecord(choice.message) || typeof choice.message.content !== "string") {
    throw new Error("API вернул пустой или неподдерживаемый ответ.");
  }
  return choice.message.content;
};

const parseApiAnalysis = (
  content: string,
  input: MealAnalysisInput,
): MealAnalysis => {
  let decoded: unknown;
  try {
    decoded = JSON.parse(content);
  } catch {
    throw new Error("API вернул невалидный JSON. Проверь настройки модели и повтори ввод.");
  }
  if (!isRecord(decoded)) throw new Error("Ответ API должен быть JSON-объектом.");
  if (!Array.isArray(decoded.parsed_items) || decoded.parsed_items.length === 0) {
    throw new Error("API не распознал ни одной позиции еды.");
  }

  const parsedItems = decoded.parsed_items.map((value): AnalyzedFood => {
    if (!isRecord(value)) throw new Error("API вернул позицию еды в неизвестном формате.");
    const name = value.name;
    const grams = value.estimated_weight_g;
    const confidence = value.confidence;
    const assumption = value.assumption;
    if (typeof name !== "string" || !name.trim()
      || typeof grams !== "number" || !Number.isFinite(grams) || grams <= 0
      || !["high", "medium", "low"].includes(String(confidence))
      || typeof assumption !== "string" || !assumption.trim()) {
      throw new Error("API вернул позицию без названия, веса, confidence или допущения.");
    }
    return {
      name: name.trim(),
      grams: Math.round(grams),
      nutrition: readMacros({ kcal: value.kcal, protein: value.protein, fat: value.fat, carbs: value.carbs }),
      confidence: confidence as AnalyzedFood["confidence"],
      assumption: assumption.trim(),
    };
  });

  readMacros(decoded.meal_totals);
  readMacros(decoded.remaining_after_meal, true);
  if (!isRecord(decoded.remaining_plan) || typeof decoded.remaining_plan.message !== "string"
    || !decoded.remaining_plan.message.trim() || !Array.isArray(decoded.remaining_plan.suggested_items)) {
    throw new Error("API вернул блок remaining_plan в неизвестном формате.");
  }

  const availableByName = new Map(input.availableProducts.map((food) => [food.name.toLocaleLowerCase("ru-RU"), food]));
  const suggestedItems = decoded.remaining_plan.suggested_items.map((value): SuggestedFood => {
    if (!isRecord(value) || typeof value.product_name !== "string"
      || typeof value.recommended_weight_g !== "number"
      || !Number.isFinite(value.recommended_weight_g) || value.recommended_weight_g <= 0) {
      throw new Error("API вернул продукт рекомендации в неизвестном формате.");
    }
    const food = availableByName.get(value.product_name.trim().toLocaleLowerCase("ru-RU"));
    if (!food) {
      throw new Error(`API предложил «${value.product_name}», которого нет в списке продуктов «в наличии». Повтори запрос или проверь корзину.`);
    }
    readMacros({ kcal: value.kcal, protein: value.protein, fat: value.fat, carbs: value.carbs });
    const grams = Math.round(value.recommended_weight_g);
    return {
      product_name: food.name,
      recommended_weight_g: grams,
      nutrition: nutritionForGrams(food.per100g, grams),
    };
  });

  const plan: RemainingPlan = {
    message: decoded.remaining_plan.message.trim(),
    suggested_items: suggestedItems,
  };
  return computeAnalysis(parsedItems, input.targets, input.consumed, plan);
};

const analyzeWithApi = async (input: MealAnalysisInput): Promise<MealAnalysis> => {
  const { apiKey, apiEndpoint, model } = input.settings;
  const availableProducts = input.availableProducts.map((food) => ({
    name: food.name,
    per_100g: macroPayload(food.per100g),
  }));
  const response = await fetch(apiEndpoint.trim(), {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey.trim()}` },
    body: JSON.stringify({
      model: model.trim(),
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `Ты точный парсер еды и бережный нутрициолог. Верни только валидный JSON без Markdown и без дополнительных полей в формате {"parsed_items":[{"name":"string","estimated_weight_g":number,"kcal":number,"protein":number,"fat":number,"carbs":number,"confidence":"medium","assumption":"string"}],"meal_totals":{"kcal":number,"protein":number,"fat":number,"carbs":number},"remaining_after_meal":{"kcal":number,"protein":number,"fat":number,"carbs":number},"remaining_plan":{"message":"string","suggested_items":[{"product_name":"string","recommended_weight_g":number,"kcal":number,"protein":number,"fat":number,"carbs":number}]}}. Для confidence выбери ровно одно значение: "high", "medium" или "low". Разбери только съеденные пользователем позиции; не выдумывай ингредиенты. Для типичных порций используй бытовые оценки: баночка йогурта 130–150 г, мякоть среднего манго 200–250 г без косточки/кожуры, жареная куриная голень 80–100 г съедобной части без кости. Всегда заполняй assumption: укажи вес, состав, жирность или способ приготовления, который предположил. Неоднозначные блюда (например, суп или бутерброд) оцени базово и ставь confidence="low"; точные веса/понятные продукты оценивай увереннее. Точно посчитай meal_totals и remaining_after_meal как target_macros минус already_eaten_today минус meal_totals; остаток может быть отрицательным. В remaining_plan.suggested_items используй исключительно названия из available_products ниже; если идеально закрыть остаток ими нельзя, честно укажи это в message и предложи ближайший подходящий вариант из списка. Если список пуст, верни пустой suggested_items. Будь спокойным, нейтральным и поддерживающим: не стыди за перебор калорий или жиров и не советуй голодать/компенсировать.`,
        },
        {
          role: "user",
          content: JSON.stringify({
            user_text: input.text,
            target_macros: macroPayload(input.targets),
            already_eaten_today: macroPayload(input.consumed),
            available_products: availableProducts,
          }),
        },
      ],
    }),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Ошибка API (${response.status}): ${detail.slice(0, 240)}`);
  }
  const payload: unknown = await response.json();
  return parseApiAnalysis(extractContent(payload), input);
};

export const aiParser: AIParser = {
  analyzeMeal: (input) => input.settings.apiKey.trim() ? analyzeWithApi(input) : mockAnalyzeMeal(input),
};

export const generateRecommendation = (remaining: Nutrition, foods: Food[]): RemainingPlan =>
  makeMockPlan(remaining, foods);
