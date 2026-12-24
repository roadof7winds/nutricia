import type { DailyTargets, FoodLogEntry, Nutrition, UserProfile } from "../types";

export const DEFAULT_TARGETS: DailyTargets = {
  calories: 1650,
  protein: 135,
  fat: 60,
  carbs: 142,
  ranges: {
    calories: { min: 1600, max: 1700 },
    protein: { min: 130, max: 145 },
    fat: { min: 55, max: 65 },
    carbs: { min: 130, max: 155 },
  },
};

export const DEFAULT_PROFILE: UserProfile = {
  sex: "female",
  age: 40,
  heightCm: 177,
  weightKg: 71,
  activity: "light",
  activityDescription: "Сидячая работа, резинки 3 раза в неделю, ежедневное плавание",
  useManualTargets: true,
  manualTargets: DEFAULT_TARGETS,
};

export const ACTIVITY_FACTORS: Record<UserProfile["activity"], number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
};

export const calculateTargets = (profile: UserProfile): DailyTargets => {
  const { weightKg, heightCm, age, activity } = profile;
  const sexOffset = profile.sex === "female" ? -161 : 5;
  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + sexOffset;
  const calories = Math.max(1200, Math.round((bmr * ACTIVITY_FACTORS[activity] * 0.85) / 50) * 50);
  const protein = Math.round(weightKg * 1.9);
  const fat = Math.round(weightKg * 0.85);
  const carbs = Math.max(0, Math.round((calories - protein * 4 - fat * 9) / 4));
  return {
    calories,
    protein,
    fat,
    carbs,
    ranges: {
      calories: { min: Math.round(calories * 0.97), max: Math.round(calories * 1.03) },
      protein: { min: Math.round(protein * 0.96), max: Math.round(protein * 1.07) },
      fat: { min: Math.round(fat * 0.92), max: Math.round(fat * 1.08) },
      carbs: { min: Math.round(carbs * 0.92), max: Math.round(carbs * 1.09) },
    },
  };
};

export const getTargets = (profile: UserProfile): DailyTargets =>
  profile.useManualTargets ? profile.manualTargets : calculateTargets(profile);

export const sumNutrition = (entries: FoodLogEntry[]): Nutrition =>
  entries.reduce(
    (total, entry) => ({
      calories: total.calories + entry.nutrition.calories,
      protein: total.protein + entry.nutrition.protein,
      fat: total.fat + entry.nutrition.fat,
      carbs: total.carbs + entry.nutrition.carbs,
    }),
    { calories: 0, protein: 0, fat: 0, carbs: 0 },
  );

export const remainingNutrition = (targets: Nutrition, consumed: Nutrition): Nutrition => ({
  calories: targets.calories - consumed.calories,
  protein: targets.protein - consumed.protein,
  fat: targets.fat - consumed.fat,
  carbs: targets.carbs - consumed.carbs,
});

export const scaleNutrition = (nutrition: Nutrition, grams: number, originalGrams: number): Nutrition => {
  const factor = originalGrams > 0 ? grams / originalGrams : 0;
  return {
    calories: Math.round(nutrition.calories * factor),
    protein: Math.round(nutrition.protein * factor * 10) / 10,
    fat: Math.round(nutrition.fat * factor * 10) / 10,
    carbs: Math.round(nutrition.carbs * factor * 10) / 10,
  };
};

export const nutritionForGrams = (per100g: Nutrition, grams: number): Nutrition => ({
  calories: Math.round((per100g.calories * grams) / 100),
  protein: Math.round((per100g.protein * grams) / 100),
  fat: Math.round((per100g.fat * grams) / 100),
  carbs: Math.round((per100g.carbs * grams) / 100),
});
