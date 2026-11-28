// Pure functions: no DOM, no fetch. Easy to test and to move to a server later.
const norm = (s) => String(s ?? '').toLowerCase();

export function filterPrograms(programs, uniById, { query = '', subjectId = '' } = {}) {
  const q = norm(query).trim();
  return programs.filter((p) => {
    if (subjectId && !p.exams.some((e) => e.subjectId === subjectId)) return false;
    if (!q) return true;
    const uniName = Object.values(uniById.get(p.universityId)?.name ?? {}).join(' ');
    return norm(`${Object.values(p.name).join(' ')} ${uniName}`).includes(q);
  });
}
