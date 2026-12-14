import { asset } from '../router.js';
import { authConfig } from '../auth-config.js';

export const editableContent = {
  programs: 'data/programs.json',
  universities: 'data/universities.json',
  'program-names': 'data/program-names.json',
  subjects: 'data/subjects.json',
  topics: 'data/topics.json',
  curriculum: 'data/naec/01_naec_ders_programlari.json',
  archive: 'data/naec/02_naec_gecmis_sinavlar_2024-2026.json',
  bank: 'data/naec/03_naec_soru_bankasi.json',
  quizzes: 'data/naec/04_naec_quizler.json',
  resources: 'data/naec/05_naec_kaynaklar_ve_istatistikler.json',
  'teacher-catalog': 'data/teacher-catalog.json',
  'teacher-statistics': 'data/teacher-statistics.json',
  'az-resources': 'data/az-resources.json',
  sources: 'data/sources.json',
  'verified-keys': 'data/naec/verified-exam-keys.json',
  'question-translations': 'data/naec/question-translations.json',
  'locale-az': 'locales/az.json',
  'locale-en': 'locales/en.json',
  'locale-ka': 'locales/ka.json',
  'locale-tr': 'locales/tr.json',
  'locale-ru': 'locales/ru.json',
};
const keyByPath = new Map(Object.entries(editableContent).map(([key, path]) => [path, key]));
const documents = new Map();
let publicationIndex;

export function invalidateContentCache() {
  publicationIndex = undefined;
  documents.clear();
}

async function fetchJson(path, signal) {
  const response = await fetch(asset(path), { signal });
  if (!response.ok) throw new Error(`Could not load ${path}: ${response.status}`);
  return response.json();
}

export async function fetchContent(path, signal) {
  if (path !== editableContent.bank) return fetchJson(path, signal);
  const [bank, additions] = await Promise.all([
    fetchJson(path, signal),
    fetchJson('data/naec/additional-original-practice.json', signal),
  ]);
  const original = new Map(bank.original_practice.map((question) => [question.id, question]));
  for (const question of additions) original.set(question.id, question);
  return { ...bank, original_practice: [...original.values()], original_practice_count: original.size };
}

async function getPublicRows(query) {
  const url = new URL('/rest/v1/ips_content_overrides', authConfig.url);
  url.search = new URLSearchParams({ state: 'eq.published', ...query });
  const response = await fetch(url, {
    headers: { apikey: authConfig.publishableKey }, signal: AbortSignal.timeout(2000), cache: 'no-store',
  });
  if (!response.ok) throw new Error('Published content is unavailable');
  return response.json();
}

function getPublicationIndex() {
  if (!publicationIndex) {
    const pending = getPublicRows({ select: 'dataset' }).then((rows) => new Set(rows.map((row) => row.dataset)));
    publicationIndex = pending;
    pending.catch(() => { if (publicationIndex === pending) publicationIndex = undefined; });
  }
  return publicationIndex;
}

async function resolveContent(path) {
  const key = keyByPath.get(path);
  if (!key || !authConfig.url || !authConfig.publishableKey) return { document: await fetchContent(path), cacheable: true };
  const controller = new AbortController();
  const bundled = fetchContent(path, controller.signal).then((document) => ({ document }), (error) => ({ error }));
  let cacheable = false;
  try {
    cacheable = !(await getPublicationIndex()).has(key);
    if (!cacheable) {
      const [row] = await getPublicRows({ dataset: `eq.${key}`, select: 'document' });
      if (row) {
        controller.abort();
        return { document: row.document, cacheable: true };
      }
    }
  } catch { /* A network interruption does not block bundled study material. */ }
  const result = await bundled;
  if ('error' in result) throw result.error;
  return { document: result.document, cacheable };
}

export async function loadContent(path) {
  const normalized = new URL(path, 'https://ips.invalid/').pathname.slice(1);
  if (!documents.has(normalized)) {
    const evict = () => { if (documents.get(normalized) === pending) documents.delete(normalized); };
    const pending = resolveContent(normalized).then(({ document, cacheable }) => {
      if (!cacheable) evict();
      return document;
    }, (error) => {
      evict();
      throw error;
    });
    documents.set(normalized, pending);
  }
  return documents.get(normalized);
}
