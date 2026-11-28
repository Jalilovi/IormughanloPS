export const LANGS = ['en', 'az', 'ka', 'ru', 'tr']; // all languages the code supports
export const MENU_LANGS = ['en', 'az', 'ka', 'tr'];   // languages shown to users (ru hidden for now)
export const DEFAULT_LANG = 'en';

const dictionaries = {};

async function fetchLocale(lang) {
  if (dictionaries[lang]) return;
  try {
    const res = await fetch(`locales/${lang}.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    dictionaries[lang] = await res.json();
  } catch (err) {
    console.error(`Could not load locale ${lang}`, err);
    dictionaries[lang] = {};
  }
}

// English is always loaded as the fallback language.
export async function loadLocale(lang) {
  await Promise.all([fetchLocale(DEFAULT_LANG), fetchLocale(lang)]);
}

// Interface text: selected language -> English -> the key itself.
// vars fills placeholders like {shown} and {total}.
export function t(key, lang, vars = {}) {
  const text = dictionaries[lang]?.[key] ?? dictionaries[DEFAULT_LANG]?.[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (m, name) => (name in vars ? vars[name] : m));
}

// Content field like { ka, en, ... }: selected -> English -> any available.
export function pick(field, lang) {
  if (!field) return '';
  return field[lang] || field[DEFAULT_LANG] || Object.values(field)[0] || '';
}
