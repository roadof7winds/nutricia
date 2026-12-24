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
  confidence?: Confidence;
  assumption?: string;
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

export type Confidence = "high" | "medium" | "low";

export type AnalyzedFood = ParsedFood & {
  confidence: Confidence;
  assumption: string;
};

export type SuggestedFood = {
  product_name: string;
  recommended_weight_g: number;
  nutrition: Nutrition;
};

export type RemainingPlan = {
  message: string;
  suggested_items: SuggestedFood[];
};

export type MealAnalysis = {
  parsed_items: AnalyzedFood[];
  meal_totals: Nutrition;
  remaining_after_meal: Nutrition;
  remaining_plan: RemainingPlan;
};

export type MealAnalysisInput = {
  text: string;
  targets: Nutrition;
  consumed: Nutrition;
  availableProducts: Food[];
  settings: AppSettings;
};

export type AIParser = {
  analyzeMeal: (input: MealAnalysisInput) => Promise<MealAnalysis>;
};
