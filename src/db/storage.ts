import { DEFAULT_PROFILE } from "../utils/nutritionCalc";
import type { AppSettings, Food, FoodLogEntry, StoredData } from "../types";

const STORAGE_KEY = "pocket-nutritionist-v1";

const seedFoods: Food[] = [
  { id: "yogurt", name: "Йогурт греческий 2%", category: "protein", per100g: { calories: 73, protein: 9.5, fat: 2, carbs: 4 }, available: true },
  { id: "drumstick", name: "Куриная голень", category: "protein", per100g: { calories: 172, protein: 24, fat: 8, carbs: 0 }, available: true },
  { id: "chicken-breast", name: "Куриная грудка", category: "protein", per100g: { calories: 165, protein: 31, fat: 3.6, carbs: 0 }, available: true },
  { id: "chicken-hearts", name: "Куриные сердечки", category: "protein", per100g: { calories: 153, protein: 16, fat: 9, carbs: 1 }, available: true },
  { id: "egg", name: "Яйцо куриное", category: "protein", per100g: { calories: 143, protein: 13, fat: 10, carbs: 1 }, available: true },
  { id: "tuna", name: "Тунец консервированный", category: "protein", per100g: { calories: 116, protein: 26, fat: 1, carbs: 0 }, available: true },
  { id: "salmon", name: "Лосось свежий", category: "protein", per100g: { calories: 208, protein: 20, fat: 13, carbs: 0 }, available: true },
  { id: "cottage-cheese", name: "Творог 5%", category: "protein", per100g: { calories: 121, protein: 17, fat: 5, carbs: 3 }, available: true },
  { id: "rice", name: "Рис варёный", category: "carbs", per100g: { calories: 130, protein: 2.7, fat: 0.3, carbs: 28 }, available: true },
  { id: "buckwheat", name: "Гречка варёная", category: "carbs", per100g: { calories: 110, protein: 3.6, fat: 1.1, carbs: 21 }, available: true },
  { id: "granola", name: "Гранола", category: "carbs", per100g: { calories: 450, protein: 10, fat: 15, carbs: 64 }, available: true },
  { id: "oats", name: "Овсяные хлопья", category: "carbs", per100g: { calories: 366, protein: 12, fat: 6, carbs: 62 }, available: true },
  { id: "bread", name: "Хлеб цельнозерновой", category: "carbs", per100g: { calories: 247, protein: 13, fat: 4, carbs: 41 }, available: true },
  { id: "avocado", name: "Авокадо", category: "fats", per100g: { calories: 160, protein: 2, fat: 15, carbs: 9 }, available: true },
  { id: "olive-oil", name: "Оливковое масло", category: "fats", per100g: { calories: 884, protein: 0, fat: 100, carbs: 0 }, available: true },
  { id: "mango", name: "Манго", category: "produce", per100g: { calories: 60, protein: 0.8, fat: 0.4, carbs: 15 }, available: true },
  { id: "cucumber", name: "Огурец", category: "produce", per100g: { calories: 15, protein: 0.7, fat: 0.1, carbs: 3.6 }, available: true },
  { id: "tomato", name: "Помидор", category: "produce", per100g: { calories: 18, protein: 0.9, fat: 0.2, carbs: 3.9 }, available: true },
  { id: "broccoli", name: "Брокколи", category: "produce", per100g: { calories: 34, protein: 2.8, fat: 0.4, carbs: 7 }, available: true },
  { id: "spinach", name: "Шпинат", category: "produce", per100g: { calories: 23, protein: 2.9, fat: 0.4, carbs: 3.6 }, available: true },
  { id: "apple", name: "Яблоко", category: "produce", per100g: { calories: 52, protein: 0.3, fat: 0.2, carbs: 14 }, available: true },
];

const defaultSettings: AppSettings = {
  apiKey: "",
  apiEndpoint: "https://api.openai.com/v1/chat/completions",
  model: "gpt-4o-mini",
};

const initialData = (): StoredData => ({
  profile: DEFAULT_PROFILE,
  foods: seedFoods,
  entries: [],
  settings: defaultSettings,
  favorites: [],
});

export const loadData = (): StoredData => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return initialData();
    const parsed = JSON.parse(raw) as Partial<StoredData>;
    return {
      ...initialData(),
      ...parsed,
      profile: { ...DEFAULT_PROFILE, ...parsed.profile },
      foods: Array.isArray(parsed.foods) ? parsed.foods : seedFoods,
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
      settings: { ...defaultSettings, ...parsed.settings },
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
    };
  } catch (error) {
    console.error("Не удалось прочитать локальные данные приложения.", error);
    return initialData();
  }
};

export const saveData = (data: StoredData): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (error) {
    console.error("Не удалось сохранить данные в браузере.", error);
    throw new Error("Не удалось сохранить данные. Проверьте свободное место в браузере.");
  }
};

export const exportData = (data: StoredData): void => {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `pocket-nutritionist-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
};

export const importData = async (file: File): Promise<StoredData> => {
  const parsed: unknown = JSON.parse(await file.text());
  if (!parsed || typeof parsed !== "object" || !("profile" in parsed) || !("foods" in parsed) || !("entries" in parsed)) {
    throw new Error("Файл не похож на резервную копию «Карманного нутрициолога».");
  }
  const backup = parsed as StoredData;
  if (!Array.isArray(backup.foods) || !Array.isArray(backup.entries)) {
    throw new Error("В резервной копии повреждены список продуктов или дневник.");
  }
  return {
    ...initialData(),
    ...backup,
    profile: { ...DEFAULT_PROFILE, ...backup.profile },
    settings: { ...defaultSettings, ...backup.settings },
    favorites: Array.isArray(backup.favorites) ? backup.favorites : [],
  };
};

export const localDateKey = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export const entriesForDate = (entries: FoodLogEntry[], date: string): FoodLogEntry[] =>
  entries.filter((entry) => localDateKey(new Date(entry.createdAt)) === date);

export const todayKey = (): string => localDateKey(new Date());
