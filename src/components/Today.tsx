import { useState } from "react";
import { ArrowUpRight, Check, ChevronDown, ChevronUp, CircleHelp, Flame, Send, Sparkles, Trash2 } from "lucide-react";
import type { DailyTargets, FoodLogEntry, MealType, Nutrition, RemainingPlan } from "../types";

type Props = {
  targets: DailyTargets;
  consumed: Nutrition;
  entries: FoodLogEntry[];
  onAdd: (text: string, meal: MealType) => Promise<boolean>;
  onUpdateGrams: (id: string, grams: number) => void;
  onUpdateNutrition: (id: string, key: keyof Nutrition, value: number) => void;
  onDelete: (id: string) => void;
  onRepeatBreakfast: () => void;
  recommendationPlan: RemainingPlan;
  busy: boolean;
  error: string;
};

const macroList: Array<{ key: keyof Nutrition; label: string; unit: string }> = [
  { key: "calories", label: "Калории", unit: "ккал" },
  { key: "protein", label: "Белки", unit: "г" },
  { key: "fat", label: "Жиры", unit: "г" },
  { key: "carbs", label: "Углеводы", unit: "г" },
];

const mealTypes: MealType[] = ["Завтрак", "Обед", "Ужин", "Перекус"];

const MacroCard = ({ item, target, consumed, range }: { item: (typeof macroList)[number]; target: number; consumed: number; range: { min: number; max: number } }) => {
  const left = target - consumed;
  const progress = Math.min(100, Math.max(0, (consumed / Math.max(target, 1)) * 100));
  const rangeStart = (range.min / target) * 100;
  const rangeWidth = ((range.max - range.min) / target) * 100;
  return (
    <article className={`macro-card ${item.key === "calories" ? "macro-card-featured" : ""}`}>
      <div className="macro-card-top">
        <span>{item.label}</span>
        <span className="macro-consumed">{Math.round(consumed)} {item.unit}</span>
      </div>
      <div className="macro-bar">
        <span className="macro-range" style={{ left: `${rangeStart}%`, width: `${rangeWidth}%` }} />
        <span className={`macro-fill ${left < 0 ? "macro-fill-over" : ""}`} style={{ width: `${progress}%` }} />
      </div>
      <div className="macro-card-bottom">
        <span>Осталось</span>
        <strong className={left < 0 ? "over-target" : ""}>{left < 0 ? "+" : ""}{Math.abs(Math.round(left))} <small>{item.unit}</small></strong>
      </div>
    </article>
  );
};

const formatTime = (date: string): string =>
  new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit" }).format(new Date(date));

export default function Today({
  targets, consumed, entries, onAdd, onUpdateGrams, onUpdateNutrition, onDelete, onRepeatBreakfast, recommendationPlan, busy, error,
}: Props) {
  const [text, setText] = useState("");
  const [meal, setMeal] = useState<MealType>("Завтрак");
  const [expanded, setExpanded] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!text.trim() || busy) return;
    if (await onAdd(text.trim(), meal)) setText("");
  };

  return (
    <div className="screen-stack">
      <header className="welcome-row">
        <div>
          <p className="eyebrow">{new Intl.DateTimeFormat("ru-RU", { weekday: "long", day: "numeric", month: "long" }).format(new Date()).toLocaleUpperCase("ru-RU")}</p>
          <h1>Привет, хорошего дня <span>☀️</span></h1>
          <p className="muted">Спокойно заботимся о себе, шаг за шагом.</p>
        </div>
        <div className="avatar">А</div>
      </header>

      <section className="section-block">
        <div className="section-heading">
          <div>
            <p className="eyebrow">ТВОЙ ОРИЕНТИР</p>
            <h2>Остаток на сегодня</h2>
          </div>
          <button type="button" className="icon-button" aria-label="О цели" title="Ориентиры не обязаны быть точными до грамма">
            <CircleHelp size={18} />
          </button>
        </div>
        <div className="macro-grid">
          {macroList.map((item) => (
            <MacroCard key={item.key} item={item} target={targets[item.key]} consumed={consumed[item.key]} range={targets.ranges[item.key]} />
          ))}
        </div>
        <p className="range-note"><span className="range-dot" />Коридор цели: {targets.ranges.calories.min}–{targets.ranges.calories.max} ккал · белок {targets.ranges.protein.min}–{targets.ranges.protein.max} г</p>
      </section>

      <section className="section-block">
        <div className="section-heading">
          <div>
            <p className="eyebrow">ДНЕВНИК ПИТАНИЯ</p>
            <h2>Что ты ела?</h2>
          </div>
          <button className="text-button" type="button" onClick={onRepeatBreakfast}>
            <ArrowUpRight size={16} /> Повторить вчерашний завтрак
          </button>
        </div>
        <form className="food-input-card" onSubmit={(event) => void submit(event)}>
          <div className="textarea-wrap">
            <Sparkles size={17} className="input-sparkle" />
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Например: йогурт 1 банка, целый манго и куриная голень"
              rows={3}
              aria-label="Опиши, что ты съела"
            />
          </div>
          <div className="input-footer">
            <label className="meal-select">
              <span>Приём пищи</span>
              <select value={meal} onChange={(event) => setMeal(event.target.value as MealType)}>
                {mealTypes.map((option) => <option key={option}>{option}</option>)}
              </select>
              <ChevronDown size={14} />
            </label>
            <button type="submit" className="send-button" disabled={!text.trim() || busy}>
              {busy ? "Считаю…" : <><span>Добавить</span><Send size={15} /></>}
            </button>
          </div>
          {error && <p className="inline-error" role="alert">{error}</p>}
        </form>
        <p className="helper-note"><Sparkles size={13} /> Примерно оценю порции — граммовку можно будет поправить.</p>
      </section>

      <section className="recommendation-card">
        <div className="recommendation-icon"><Sparkles size={18} /></div>
        <div className="recommendation-content">
          <p className="eyebrow">БЕРЕЖНАЯ ПОДСКАЗКА</p>
          <h2>Что доесть сегодня</h2>
          <p>{recommendationPlan.message}</p>
          {recommendationPlan.suggested_items.length > 0 && (
            <div className="recommendation-items">
              {recommendationPlan.suggested_items.map((item) => (
                <div className="recommendation-item" key={`${item.product_name}-${item.recommended_weight_g}`}>
                  <strong>{item.product_name}</strong>
                  <span>{item.recommended_weight_g} г · {item.nutrition.calories} ккал · Б {item.nutrition.protein} · Ж {item.nutrition.fat} · У {item.nutrition.carbs}</span>
                </div>
              ))}
            </div>
          )}
          <span className="inventory-note"><Check size={13} /> Подсказка учитывает только продукты «в наличии»</span>
        </div>
      </section>

      <section className="section-block diary-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">СЕГОДНЯ</p>
            <h2>Записи <span className="entry-count">{entries.length}</span></h2>
          </div>
          <span className="today-total"><Flame size={15} /> {Math.round(consumed.calories)} ккал</span>
        </div>
        {entries.length === 0 ? (
          <div className="empty-state"><div className="empty-emoji">🥣</div><p>Пока пусто — добавь первый приём пищи выше.</p></div>
        ) : (
          <div className="entry-list">
            {entries.map((entry) => (
              <article className="entry-row" key={entry.id}>
                <div className="entry-emoji">{entry.meal === "Завтрак" ? "🍓" : entry.meal === "Обед" ? "🥗" : entry.meal === "Ужин" ? "🍽️" : "🍏"}</div>
                <div className="entry-main">
                  <div className="entry-title-row"><strong>{entry.name}</strong><span>{formatTime(entry.createdAt)}</span></div>
                  {entry.confidence && (
                    <span className={`confidence-tag confidence-${entry.confidence}`}>
                      {entry.confidence === "low" ? "Оценка примерная" : entry.confidence === "medium" ? "Порция оценена" : "Вес указан"}
                    </span>
                  )}
                  <p>{entry.meal} · {entry.grams} г · {entry.nutrition.protein} Б · {entry.nutrition.fat} Ж · {entry.nutrition.carbs} У</p>
                  {expanded === entry.id && (
                    <>
                      {entry.assumption && <p className="entry-assumption">{entry.assumption}</p>}
                      <label className="grams-edit">
                        Граммовка
                        <input
                          type="number"
                          min="1"
                          max="3000"
                          value={entry.grams}
                          onChange={(event) => onUpdateGrams(entry.id, Number(event.target.value))}
                        /> г
                      </label>
                      <div className="entry-nutrition-edit">
                        {(["calories", "protein", "fat", "carbs"] as const).map((key) => (
                          <label key={key}>{key === "calories" ? "Ккал" : key === "protein" ? "Б" : key === "fat" ? "Ж" : "У"}
                            <input
                              type="number"
                              min="0"
                              step={key === "calories" ? "1" : "0.1"}
                              value={entry.nutrition[key]}
                              onChange={(event) => onUpdateNutrition(entry.id, key, Number(event.target.value))}
                            />
                          </label>
                        ))}
                      </div>
                    </>
                  )}
                </div>
                <div className="entry-actions">
                  <strong>{entry.nutrition.calories} <small>ккал</small></strong>
                  <button className="entry-action" type="button" title="Изменить порцию" onClick={() => setExpanded(expanded === entry.id ? null : entry.id)}>
                    {expanded === entry.id ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </button>
                  <button className="entry-action delete-action" type="button" title="Удалить запись" onClick={() => onDelete(entry.id)}><Trash2 size={15} /></button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
      <div className="bottom-spacer" />
    </div>
  );
}
