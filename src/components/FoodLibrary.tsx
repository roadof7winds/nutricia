import { useState } from "react";
import { Check, ChevronRight, Plus, Search, ShoppingBasket, X } from "lucide-react";
import type { Food, FoodCategory } from "../types";
import { searchOpenFoodFacts, type OpenFoodFactsProduct } from "../services/openFoodFacts";

type Props = {
  foods: Food[];
  onToggle: (id: string) => void;
  onAdd: (food: Omit<Food, "id">) => void;
};

const categories: Array<{ id: FoodCategory; label: string; emoji: string; hint: string }> = [
  { id: "protein", label: "Белки", emoji: "🍗", hint: "Мясо, рыба, яйца и молочные продукты" },
  { id: "carbs", label: "Углеводы", emoji: "🌾", hint: "Крупы, хлеб и другие источники энергии" },
  { id: "fats", label: "Жиры", emoji: "🥑", hint: "Полезные жиры и масла" },
  { id: "produce", label: "Овощи и фрукты", emoji: "🥬", hint: "Свежие овощи, фрукты и зелень" },
];

const emptyFood = { name: "", category: "protein" as FoodCategory, calories: "0", protein: "0", fat: "0", carbs: "0" };

export default function FoodLibrary({ foods, onToggle, onAdd }: Props) {
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(emptyFood);
  const [catalogQuery, setCatalogQuery] = useState("");
  const [catalogResults, setCatalogResults] = useState<OpenFoodFactsProduct[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState("");
  const [selectedCatalogKey, setSelectedCatalogKey] = useState("");
  const availableCount = foods.filter((food) => food.available).length;

  const searchCatalog = async () => {
    if (!catalogQuery.trim()) return;
    setCatalogLoading(true);
    setCatalogError("");
    setCatalogResults([]);
    try {
      const results = await searchOpenFoodFacts(catalogQuery);
      setCatalogResults(results);
      if (results.length === 0) setCatalogError("В базе ничего не найдено. Можно добавить продукт вручную.");
    } catch (cause) {
      setCatalogError(cause instanceof Error ? cause.message : "Поиск временно недоступен.");
    } finally {
      setCatalogLoading(false);
    }
  };

  const selectCatalogProduct = (product: OpenFoodFactsProduct) => {
    setSelectedCatalogKey(`${product.name}-${product.brand}`);
    setForm({
      name: product.brand ? `${product.name} (${product.brand})` : product.name,
      category: product.category,
      calories: String(product.per100g.calories),
      protein: String(product.per100g.protein),
      fat: String(product.per100g.fat),
      carbs: String(product.per100g.carbs),
    });
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) return;
    onAdd({
      name: form.name.trim(),
      category: form.category,
      per100g: { calories: Number(form.calories), protein: Number(form.protein), fat: Number(form.fat), carbs: Number(form.carbs) },
      available: true,
    });
    setForm(emptyFood);
    setCatalogQuery("");
    setCatalogResults([]);
    setCatalogError("");
    setSelectedCatalogKey("");
    setAdding(false);
  };

  return (
    <div className="screen-stack">
      <header className="page-header">
        <p className="eyebrow">ТВОИ ЗАПАСЫ</p>
        <h1>Моя корзина <span>🧺</span></h1>
        <p>Отметь, что сейчас есть дома. Подсказки будут опираться только на эти продукты.</p>
      </header>
      <div className="basket-summary">
        <div className="basket-summary-icon"><ShoppingBasket size={19} /></div>
        <div><strong>{availableCount} продуктов в наличии</strong><span>из {foods.length} в твоей базе</span></div>
        <span className="basket-live"><i /> Обновлено</span>
      </div>
      <label className="search-field">
        <Search size={17} />
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Найти продукт" />
        {search && <button type="button" aria-label="Очистить поиск" onClick={() => setSearch("")}><X size={15} /></button>}
      </label>

      {categories.map((category) => {
        const categoryFoods = foods.filter((food) => food.category === category.id && food.name.toLowerCase().includes(search.toLowerCase()));
        if (categoryFoods.length === 0) return null;
        const count = categoryFoods.filter((food) => food.available).length;
        return (
          <section className="food-category" key={category.id}>
            <div className="category-heading">
              <span className="category-emoji">{category.emoji}</span>
              <div><h2>{category.label}</h2><p>{category.hint}</p></div>
              <span className="category-count">{count}/{categoryFoods.length}</span>
            </div>
            <div className="food-card-list">
              {categoryFoods.map((food) => (
                <button className={`food-item ${food.available ? "food-item-active" : ""}`} type="button" key={food.id} onClick={() => onToggle(food.id)} aria-pressed={food.available}>
                  <span className={`food-checkbox ${food.available ? "checked" : ""}`}>{food.available && <Check size={13} />}</span>
                  <span className="food-item-name">{food.name}<small>{food.per100g.calories} ккал · Б {food.per100g.protein} · Ж {food.per100g.fat} · У {food.per100g.carbs} / 100 г</small></span>
                  <span className={`availability ${food.available ? "available" : ""}`}>{food.available ? "Есть" : "Нет"}</span>
                </button>
              ))}
            </div>
          </section>
        );
      })}

      <button className="add-food-button" type="button" onClick={() => setAdding(!adding)}>
        {adding ? <X size={17} /> : <Plus size={17} />} {adding ? "Скрыть форму" : "Добавить свой продукт"}
      </button>
      {adding && (
        <form className="custom-food-form" onSubmit={submit}>
          <h2>Новый продукт</h2>
          <div className="catalog-search">
            <label>Найти в Open Food Facts
              <input
                value={catalogQuery}
                onChange={(event) => setCatalogQuery(event.target.value)}
                placeholder="Например, фета или гречневый хлеб"
              />
            </label>
            <button type="button" className="catalog-search-button" onClick={() => void searchCatalog()} disabled={catalogLoading || catalogQuery.trim().length < 2}>
              <Search size={15} /> {catalogLoading ? "Ищу..." : "Найти"}
            </button>
          </div>
          {catalogError && <p className="catalog-message catalog-error" role="alert">{catalogError}</p>}
          {catalogLoading && <div className="catalog-loading" role="status"><span /><p>Ищем подходящие продукты...</p></div>}
          {catalogResults.length > 0 && (
            <div className="catalog-results">
              <div className="catalog-results-heading">
                <span>Найденные продукты</span>
                <small>{catalogResults.length}</small>
              </div>
              <div className="catalog-results-list">
                {catalogResults.map((product) => {
                  const key = `${product.name}-${product.brand}`;
                  const selected = selectedCatalogKey === key;
                  return (
                    <button
                      type="button"
                      className={`catalog-result ${selected ? "catalog-result-selected" : ""}`}
                      key={key}
                      onClick={() => selectCatalogProduct(product)}
                      aria-pressed={selected}
                    >
                      <span className="catalog-result-copy">
                        <strong>{product.name}</strong>
                        {product.brand && <small>{product.brand}</small>}
                      </span>
                      <span className="catalog-result-macros">
                        <span><b>{product.per100g.calories}</b> ккал</span>
                        <span>Б <b>{product.per100g.protein}</b></span>
                        <span>Ж <b>{product.per100g.fat}</b></span>
                        <span>У <b>{product.per100g.carbs}</b></span>
                      </span>
                      <span className="catalog-result-action">
                        {selected ? <Check size={14} /> : <ChevronRight size={14} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <label>Название<input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Например, сыр фета" /></label>
          <label>Категория<select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value as FoodCategory })}>{categories.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
          <p className="form-subtitle">Пищевая ценность на 100 г</p>
          <div className="nutrition-inputs">
            {(["calories", "protein", "fat", "carbs"] as const).map((field) => (
              <label key={field}>{field === "calories" ? "Ккал" : field === "protein" ? "Белки" : field === "fat" ? "Жиры" : "Углеводы"}
                <input type="number" min="0" step="0.1" value={form[field]} onChange={(event) => setForm({ ...form, [field]: event.target.value })} />
              </label>
            ))}
          </div>
          <button type="submit" className="primary-button">Сохранить продукт</button>
        </form>
      )}
      <p className="subtle-footnote">Данные продуктов — ориентировочные. Для точных значений сверяйся с упаковкой.</p>
      <div className="bottom-spacer" />
    </div>
  );
}
