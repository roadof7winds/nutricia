import { useRef, useState } from "react";
import { AlertCircle, Check, Download, KeyRound, ShieldCheck, Upload } from "lucide-react";
import type { ActivityLevel, AppSettings, UserProfile } from "../types";
import { calculateTargets, getTargets } from "../utils/nutritionCalc";

type Props = {
  profile: UserProfile;
  settings: AppSettings;
  onProfileChange: (profile: UserProfile) => void;
  onSettingsChange: (settings: AppSettings) => void;
  onExport: () => void;
  onImport: (file: File) => Promise<void>;
};

const activityLabels: Record<ActivityLevel, string> = {
  sedentary: "Преимущественно сидячий образ жизни",
  light: "Лёгкая активность: тренировки 1–3 раза в неделю",
  moderate: "Умеренная активность: 3–5 тренировок в неделю",
  active: "Высокая активность: интенсивные тренировки",
};

export default function Profile({ profile, settings, onProfileChange, onSettingsChange, onExport, onImport }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [importMessage, setImportMessage] = useState("");
  const targets = getTargets(profile);
  const calculated = calculateTargets(profile);

  const update = <K extends keyof UserProfile>(key: K, value: UserProfile[K]) => onProfileChange({ ...profile, [key]: value });
  const updateManualTarget = (key: "calories" | "protein" | "fat" | "carbs", value: number) => {
    const ranges = { ...profile.manualTargets.ranges };
    const halfRange = key === "calories" ? 50 : key === "protein" ? 7 : key === "fat" ? 5 : 12;
    ranges[key] = { min: Math.max(0, value - halfRange), max: value + halfRange };
    onProfileChange({ ...profile, manualTargets: { ...profile.manualTargets, [key]: value, ranges } });
  };

  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      await onImport(file);
      setImportMessage("Резервная копия восстановлена.");
    } catch (error) {
      setImportMessage(error instanceof Error ? error.message : "Не удалось импортировать файл.");
    } finally {
      event.target.value = "";
    }
  };

  return (
    <div className="screen-stack">
      <header className="page-header">
        <p className="eyebrow">ПЕРСОНАЛЬНЫЕ НАСТРОЙКИ</p>
        <h1>Твой профиль <span>🌿</span></h1>
        <p>Цифры — ориентир, а не строгие правила. Меняй их, когда это нужно.</p>
      </header>

      <section className="settings-card">
        <div className="card-title-row"><div className="settings-icon sage"><span>◉</span></div><div><h2>О тебе</h2><p>Нужно для примерного расчёта нормы</p></div></div>
        <div className="profile-fields">
          <label>Пол<select value={profile.sex} onChange={(event) => update("sex", event.target.value as UserProfile["sex"])}><option value="female">Женский</option><option value="male">Мужской</option></select></label>
          <label>Возраст<input type="number" min="14" max="110" value={profile.age} onChange={(event) => update("age", Number(event.target.value))} /></label>
          <label>Рост, см<input type="number" min="100" max="250" value={profile.heightCm} onChange={(event) => update("heightCm", Number(event.target.value))} /></label>
          <label>Вес, кг<input type="number" min="35" max="300" step="0.1" value={profile.weightKg} onChange={(event) => update("weightKg", Number(event.target.value))} /></label>
        </div>
        <label className="stacked-label">Активность
          <select value={profile.activity} onChange={(event) => update("activity", event.target.value as ActivityLevel)}>
            {Object.entries(activityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="stacked-label">Твой ритм<textarea value={profile.activityDescription} onChange={(event) => update("activityDescription", event.target.value)} rows={2} /></label>
      </section>

      <section className="settings-card">
        <div className="card-title-row"><div className="settings-icon peach">✦</div><div><h2>Цель на день</h2><p>Снижение жировой массы с умеренным дефицитом</p></div></div>
        <label className="toggle-row">
          <span><strong>Использовать ручные цели КБЖУ</strong><small>Можно задать комфортный ориентир самостоятельно</small></span>
          <input type="checkbox" checked={profile.useManualTargets} onChange={(event) => update("useManualTargets", event.target.checked)} />
        </label>
        <div className="target-grid">
          {(["calories", "protein", "fat", "carbs"] as const).map((key) => (
            <label key={key} className="target-input">{key === "calories" ? "Ккал" : key === "protein" ? "Белки, г" : key === "fat" ? "Жиры, г" : "Углеводы, г"}
              <input
                type="number"
                min="0"
                disabled={!profile.useManualTargets}
                value={profile.useManualTargets ? profile.manualTargets[key] : targets[key]}
                onChange={(event) => updateManualTarget(key, Number(event.target.value))}
              />
            </label>
          ))}
        </div>
        <div className="calculation-note">
          <span><Check size={14} /> {profile.useManualTargets ? "Текущий ориентир задан вручную" : "Расчёт Миффлина — Сан-Жеора с умеренным дефицитом ~15%"}</span>
          <span>По формуле: {calculated.calories} ккал · Б {calculated.protein} г · Ж {calculated.fat} г · У {calculated.carbs} г</span>
        </div>
      </section>

      <section className="settings-card">
        <div className="card-title-row"><div className="settings-icon lavender"><KeyRound size={17} /></div><div><h2>Подключение ИИ</h2><p>Без ключа приложение использует локальный mock</p></div></div>
        <label className="stacked-label">API endpoint (OpenAI-совместимый)
          <input type="url" value={settings.apiEndpoint} onChange={(event) => onSettingsChange({ ...settings, apiEndpoint: event.target.value })} placeholder="https://api.openai.com/v1/chat/completions" />
        </label>
        <label className="stacked-label">Модель
          <input value={settings.model} onChange={(event) => onSettingsChange({ ...settings, model: event.target.value })} placeholder="gpt-4o-mini" />
        </label>
        <label className="stacked-label">API-ключ
          <input type="password" autoComplete="off" value={settings.apiKey} onChange={(event) => onSettingsChange({ ...settings, apiKey: event.target.value })} placeholder="Вставь ключ для разбора еды" />
        </label>
        <p className="privacy-note"><ShieldCheck size={15} /> Ключ хранится только в этом браузере. Запрос отправляется выбранному API напрямую — для личного использования.</p>
        <div className={`mode-badge ${settings.apiKey.trim() ? "mode-api" : ""}`}><span />{settings.apiKey.trim() ? "Подключён API-парсер" : "Сейчас работает локальный mock"}</div>
      </section>

      <section className="settings-card">
        <div className="card-title-row"><div className="settings-icon blue"><Download size={17} /></div><div><h2>Твои данные</h2><p>Резервная копия дневника и корзины</p></div></div>
        <div className="backup-actions">
          <button type="button" className="secondary-button" onClick={onExport}><Download size={16} /> Экспорт JSON</button>
          <button type="button" className="secondary-button" onClick={() => fileInput.current?.click()}><Upload size={16} /> Импорт JSON</button>
          <input ref={fileInput} hidden type="file" accept="application/json,.json" onChange={(event) => void handleImport(event)} />
        </div>
        {importMessage && <p className={`import-message ${importMessage.includes("восстановлена") ? "" : "inline-error"}`}>{importMessage.includes("восстановлена") ? <Check size={14} /> : <AlertCircle size={14} />}{importMessage}</p>}
      </section>
      <p className="disclaimer">Приложение помогает вести личные заметки и не заменяет медицинскую консультацию.</p>
      <div className="bottom-spacer" />
    </div>
  );
}
