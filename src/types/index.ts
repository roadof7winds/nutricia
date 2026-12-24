export type Nutrition = {
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
};

export type MacroKey = keyof Nutrition;
export type FoodCategory = "protein" | "carbs" | "fats" | "produce";
export type MealType = "Завтрак" | "Обед" | "Ужин" | "Перекус";
export type ActivityLevel = "sedentary" | "light" | "moderate" | "active";

export type Food = {
  id: string;
  name: string;
  category: FoodCategory;
  per100g: Nutrition;
  available: boolean;
};

export type FoodLogEntry = {
  id: string;
  name: string;
  grams: number;
  nutrition: Nutrition;
  meal: MealType;
  createdAt: string;
};

export type DailyTargets = Nutrition & {
  ranges: Record<MacroKey, { min: number; max: number }>;
};

export type UserProfile = {
  sex: "female" | "male";
  age: number;
  heightCm: number;
  weightKg: number;
  activity: ActivityLevel;
  activityDescription: string;
  useManualTargets: boolean;
  manualTargets: DailyTargets;
};

export type AppSettings = {
  apiKey: string;
  apiEndpoint: string;
  model: string;
};

export type StoredData = {
  profile: UserProfile;
  foods: Food[];
  entries: FoodLogEntry[];
  settings: AppSettings;
  favorites: Array<{ id: string; name: string; foods: FoodLogEntry[] }>;
};

export type ParsedFood = {
  name: string;
  grams: number;
  nutrition: Nutrition;
};

export type AIParser = {
  parseMealText: (text: string, apiKey: string, endpoint: string, model: string) => Promise<ParsedFood[]>;
};
