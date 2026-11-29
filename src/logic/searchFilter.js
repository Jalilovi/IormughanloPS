// Pure functions: no DOM, no fetch. Typo-tolerant search across languages.

// "Tıp" -> "tip", "Mühendislik" -> "muhendislik", "Azərbaycan" -> "azerbaycan"
export function fold(s) {
  return String(s ?? '').toLowerCase()
    .replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/ə/g, 'e').replace(/ё/g, 'е');
}
export const tokens = (s) => fold(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

function lev(a, b) {
  const m = a.length, n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

// 3 = exact word, 2 = prefix match (handles endings like -ligi), 1 = small typo, 0 = no match
function tokenScore(q, words) {
  if (words.has(q)) return 3;
  if (q.length <= 3) return 0;
  const stem = q.length > 6 ? q.slice(0, -2) : q;
  let best = 0;
  for (const w of words) {
    if (w.startsWith(stem) || (w.length >= 5 && q.startsWith(w))) { best = 2; break; }
    if (q.length >= 5 && w.length >= 4) {
      const n = Math.min(6, q.length, w.length);
      if (n >= 4 && lev(q.slice(0, n), w.slice(0, n)) <= 1) best = 1;
      else if (Math.abs(q.length - w.length) <= 2 && lev(q, w) <= (q.length >= 7 ? 2 : 1)) best = 1;
    }
  }
  return best;
}

// Two bags of words per program: its own names (strong) and field keywords + university (weak).
export function buildIndex(programs, { uniById, namesById, catById }) {
  return programs.map((p) => {
    const own = [...Object.values(p.name), ...Object.values(p.title ?? {}), ...Object.values(namesById.get(p.core) ?? {})].join(' ');
    const weak = [
      ...Object.values(uniById.get(p.universityId)?.name ?? {}),
      ...p.categoryIds.flatMap((id) => [...Object.values(catById.get(id)?.label ?? {}), ...(catById.get(id)?.keywords ?? [])]),
    ].join(' ');
    return { p, own: new Set(tokens(own)), weak: new Set(tokens(weak)) };
  });
}

// Filters by field and exam subject, then ranks by how well the query matches.
export function searchPrograms(index, { query = '', categoryId = '', subjectId = '' } = {}) {
  const qs = tokens(query);
  const out = [];
  index.forEach(({ p, own, weak }, order) => {
    if (categoryId && !p.categoryIds.includes(categoryId)) return;
    if (subjectId && !p.exams.some((e) => e.subjectId === subjectId)) return;
    let score = 0, hits = 0;
    for (const q of qs) { const s = Math.max(tokenScore(q, own) * 2, tokenScore(q, weak)); if (s) { score += s; hits += 1; } }
    if (qs.length && hits === 0) return;
    out.push({ p, rank: hits * 10 + score, order });
  });
  if (qs.length) out.sort((a, b) => b.rank - a.rank || a.order - b.order);
  return out.map((x) => x.p);
}
