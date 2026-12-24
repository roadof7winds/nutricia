import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Leaf, UserRound, Utensils } from "lucide-react";
import type { Food, FoodLogEntry, MealType, StoredData } from "./types";
import { aiParser, generateRecommendation } from "./services/aiParser";
import { entriesForDate, exportData, importData, loadData, localDateKey, saveData, todayKey } from "./db/storage";
import { getTargets, nutritionForGrams, remainingNutrition, sumNutrition } from "./utils/nutritionCalc";
import Today from "./components/Today";
import FoodLibrary from "./components/FoodLibrary";
import Profile from "./components/Profile";

type Tab = "today" | "foods" | "profile";
type Notice = { id: number; text: string };

const createId = () => typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;

export default function App() {
  const [data, setData] = useState<StoredData>(() => loadData());
  const [tab, setTab] = useState<Tab>("today");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [recommendationError, setRecommendationError] = useState("");
  const [recommendationLoading, setRecommendationLoading] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const showNotice = (text: string) => {
    setNotice({ id: Date.now(), text });
    window.setTimeout(() => setNotice(null), 3000);
  };

  const persist = (next: StoredData) => {
    try {
      saveData(next);
      setData(next);
    } catch (cause) {
      showNotice(cause instanceof Error ? cause.message : "Не удалось сохранить данные.");
      throw cause;
    }
  };
  const currentDate = todayKey();
  const todayEntries = useMemo(() => entriesForDate(data.entries, currentDate), [data.entries, currentDate]);
  const consumed = useMemo(() => sumNutrition(todayEntries), [todayEntries]);
  const targets = getTargets(data.profile);
  const remaining = remainingNutrition(targets, consumed);
  const [recommendation, setRecommendation] = useState("");

  useEffect(() => {
    let active = true;
    setRecommendationLoading(true);
    setRecommendationError("");
    const timer = window.setTimeout(() => {
      void generateRecommendation(remaining, data.foods, data.settings)
        .then((result) => {
          if (active) setRecommendation(result);
        })
        .catch((cause: unknown) => {
          if (active) setRecommendationError(cause instanceof Error ? cause.message : "Не удалось получить рекомендацию.");
        })
        .finally(() => {
          if (active) setRecommendationLoading(false);
        });
    }, 350);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [remaining.calories, remaining.protein, remaining.fat, remaining.carbs, data.foods, data.settings]);

  const handleAddMeal = async (text: string, meal: MealType) => {
    setBusy(true);
    setError("");
    try {
      const parsed = await aiParser.parseMealText(text, data.settings.apiKey, data.settings.apiEndpoint, data.settings.model);
      const createdAt = new Date().toISOString();
      const entries: FoodLogEntry[] = parsed.map((item) => ({
        id: createId(),
        name: item.name,
        grams: item.grams,
        nutrition: item.nutrition,
        meal,
        createdAt,
      }));
      persist({ ...data, entries: [...data.entries, ...entries] });
      showNotice(`${entries.length} ${entries.length === 1 ? "продукт добавлен" : "продукта добавлено"} в дневник`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не удалось разобрать запись. Попробуй ещё раз.");
    } finally {
      setBusy(false);
    }
  };

  const updateEntryGrams = (id: string, grams: number) => {
    if (!Number.isFinite(grams) || grams < 1) return;
    const nextEntries = data.entries.map((entry) => {
      if (entry.id !== id) return entry;
      const food = data.foods.find((item) => item.name === entry.name);
      if (food) return { ...entry, grams, nutrition: nutritionForGrams(food.per100g, grams) };
      return { ...entry, grams, nutrition: {
        calories: Math.round(entry.nutrition.calories * grams / entry.grams),
        protein: Math.round(entry.nutrition.protein * grams / entry.grams * 10) / 10,
        fat: Math.round(entry.nutrition.fat * grams / entry.grams * 10) / 10,
        carbs: Math.round(entry.nutrition.carbs * grams / entry.grams * 10) / 10,
      } };
    });
    persist({ ...data, entries: nextEntries });
  };

  const updateEntryNutrition = (id: string, key: keyof FoodLogEntry["nutrition"], value: number) => {
    if (!Number.isFinite(value) || value < 0) return;
    persist({
      ...data,
      entries: data.entries.map((entry) =>
        entry.id === id ? { ...entry, nutrition: { ...entry.nutrition, [key]: value } } : entry,
      ),
    });
  };

  const repeatBreakfast = () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = localDateKey(yesterday);
    const breakfast = entriesForDate(data.entries, yesterdayKey).filter((entry) => entry.meal === "Завтрак");
    if (breakfast.length === 0) {
      showNotice("Во вчерашнем дневнике пока нет завтрака.");
      return;
    }
    const now = new Date().toISOString();
    const copies = breakfast.map((entry) => ({ ...entry, id: createId(), createdAt: now }));
    persist({ ...data, entries: [...data.entries, ...copies] });
    showNotice("Вчерашний завтрак добавлен в дневник.");
  };

  const addFood = (food: Omit<Food, "id">) => {
    const nextFood: Food = { ...food, id: createId() };
    persist({ ...data, foods: [...data.foods, nextFood] });
    showNotice(`${food.name} добавлен в корзину.`);
  };

  const handleImport = async (file: File) => {
    const imported = await importData(file);
    persist(imported);
  };

  return (
    <div className="app-shell">
      <div className="app-frame">
        <div className="brand-row"><div className="brand-mark"><Leaf size={17} /></div><span>карманный <strong>нутрициолог</strong></span><span className="local-badge"><i /> локально</span></div>
        <main className="main-content">
          {tab === "today" && (
            <Today
              targets={targets}
              consumed={consumed}
              entries={todayEntries}
              onAdd={handleAddMeal}
              onUpdateGrams={updateEntryGrams}
              onUpdateNutrition={updateEntryNutrition}
              onDelete={(id) => persist({ ...data, entries: data.entries.filter((entry) => entry.id !== id) })}
              onRepeatBreakfast={repeatBreakfast}
              recommendation={recommendation}
              recommendationError={recommendationError}
              recommendationLoading={recommendationLoading}
              busy={busy}
              error={error}
            />
          )}
          {tab === "foods" && <FoodLibrary foods={data.foods} onToggle={(id) => persist({ ...data, foods: data.foods.map((food) => food.id === id ? { ...food, available: !food.available } : food) })} onAdd={addFood} />}
          {tab === "profile" && (
            <Profile
              profile={data.profile}
              settings={data.settings}
              onProfileChange={(profile) => persist({ ...data, profile })}
              onSettingsChange={(settings) => persist({ ...data, settings })}
              onExport={() => exportData(data)}
              onImport={handleImport}
            />
          )}
        </main>
        <nav className="bottom-nav" aria-label="Основная навигация">
          <button type="button" className={tab === "today" ? "nav-item active" : "nav-item"} onClick={() => setTab("today")} aria-current={tab === "today" ? "page" : undefined}>
            <span className="nav-icon"><CalendarDays size={19} /></span><span>Сегодня</span>
          </button>
          <button type="button" className={tab === "foods" ? "nav-item active" : "nav-item"} onClick={() => setTab("foods")} aria-current={tab === "foods" ? "page" : undefined}>
            <span className="nav-icon"><Utensils size={19} /></span><span>Продукты</span>
          </button>
          <button type="button" className={tab === "profile" ? "nav-item active" : "nav-item"} onClick={() => setTab("profile")} aria-current={tab === "profile" ? "page" : undefined}>
            <span className="nav-icon"><UserRound size={19} /></span><span>Профиль</span>
          </button>
        </nav>
      </div>
      {notice && <div key={notice.id} className="toast" role="status">{notice.text}</div>}
    </div>
  );
}
