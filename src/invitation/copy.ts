/** Invitation copy. Swap PLANS when the real evening is written. */

export const VOICE_SCRIPT =
  "Снежок. Если ты это слушаешь, значит кнопка «нет» так и не убежала. Я не буду долго говорить. Просто хочу тебя увидеть. Выбери день, время и кухню. Дальше уже моя забота. Буду ждать.";

export const WORD_ANSWERS = ["снежок", "снежком", "снежинка", "снежка", "снежочек"];

export const TIMES = ["17:00", "18:00", "19:00", "19:30", "20:00", "21:00"] as const;

export const CUISINES = [
  { id: "japanese", title: "Японская", note: "роллы, рамен, тёплый чай" },
  { id: "italian", title: "Итальянская", note: "паста и долгий стол" },
  { id: "georgian", title: "Грузинская", note: "хинкали, сыр, не спешить" },
  { id: "grill", title: "Мясная", note: "огонь и тарелка на двоих" },
  { id: "european", title: "Европейская", note: "просто красивый ужин" },
  { id: "sweet", title: "Сладкая", note: "десерт как главное блюдо" },
] as const;

export const PLANS = [
  {
    id: "table",
    title: "Только стол",
    note: "Никуда не бежим. Сидим, пока не выговорят.",
  },
  {
    id: "walk",
    title: "Ужин и прогулка",
    note: "После счёта — куда скажешь. Без маршрута.",
  },
  {
    id: "yours",
    title: "Твой сценарий",
    note: "Ты решаешь, с чего начать и где закончить.",
  },
  {
    id: "surprise",
    title: "Сюрприз",
    note: "Этот кусок я допишу ближе к дню.",
  },
] as const;

export type CuisineId = (typeof CUISINES)[number]["id"];
export type PlanId = (typeof PLANS)[number]["id"];

export function normalizeWord(raw: string) {
  return raw
    .trim()
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^a-zа-я0-9]/gi, "");
}

export function wordOpens(raw: string) {
  return WORD_ANSWERS.includes(normalizeWord(raw));
}

export function cuisineById(id: string) {
  return CUISINES.find((item) => item.id === id);
}

export function planById(id: string) {
  return PLANS.find((item) => item.id === id);
}

export function prettyDate(iso: string) {
  if (!iso) return "";
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return iso;
  const date = new Date(year, month - 1, day);
  const sameYear = year === new Date().getFullYear();
  return date.toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    year: sameYear ? undefined : "numeric",
  });
}

export function todayISO() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}
