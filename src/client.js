import { createClient } from "@supabase/supabase-js";
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const configured = Boolean(url && key);
export const supabase = configured ? createClient(url, key) : null;
export function message(error) {
  const text = error?.message || "";
  const errors = {
    INVALID_DURATION: "1 минуттан 168 сағатқа дейінгі уақытты таңдаңыз.",
    EXPIRED: "Уақыт аяқталды. Жауап жіберу жабық.",
    LOCKED: "Бұл кезең әлі ашылған жоқ.",
    CONFLICT: "Жауап басқа терезеде өзгертілді. Сақталған нұсқаны тексеріңіз.",
    RESET: "Эксперимент қайта басталды. Бетті жаңартыңыз.",
    EMPTY_ANSWER: "Алдымен өз ойыңызды жазыңыз.",
    NOT_AUTHORIZED: "Бұл аккаунтқа кіруге рұқсат жоқ.",
    INVALID_ANSWER: "Жауап 20 000 таңбадан аспауы керек.",
  };
  return (
    Object.entries(errors).find(([key]) => text.includes(key))?.[1] ||
    "Байланыс орнатылмады. Қайта көріңіз. Жазған мәтініңіз осы терезеде сақталады."
  );
}
