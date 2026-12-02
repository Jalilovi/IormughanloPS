const catalog = [
  {
    id: 'naec',
    name: 'NAEC',
    description: 'naecDescription',
    datasets: {
      curriculum: '01_naec_ders_programlari.json',
      archive: '02_naec_gecmis_sinavlar_2024-2026.json',
      bank: '03_naec_soru_bankasi.json',
      quizzes: '04_naec_quizler.json',
      resources: '05_naec_kaynaklar_ve_istatistikler.json',
    },
  },
];

const requests = new Map();
export const practiceCatalog = catalog;

async function readDataset(track, key) {
  const path = `data/${track.id}/${track.datasets[key]}`;
  if (!requests.has(path)) {
    const pending = fetch(path).then((response) => {
      if (!response.ok) throw new Error(`Could not load ${path}: ${response.status}`);
      return response.json();
    }).catch((error) => {
      requests.delete(path);
      throw error;
    });
    requests.set(path, pending);
  }
  return requests.get(path);
}

const index = (rows = []) => new Map(rows.map((row) => [row.id, row]));

export async function getPracticeData(track, keys) {
  const data = Object.fromEntries(await Promise.all(keys.map(async (key) => [key, await readDataset(track, key)])));
  const references = (data.bank?.official_exam_references ?? []).flatMap((record) => record.items);
  return {
    subjects: index(data.curriculum?.subjects),
    topics: index(data.curriculum?.topics),
    sources: index(data.curriculum?.sources),
    reading: data.curriculum?.georgian_literature_reading_index,
    exams: index(data.archive?.exams),
    assets: index(data.archive?.assets),
    examIndexes: data.archive?.source_indexes,
    questions: index(data.bank?.original_practice),
    references: index(references),
    quizzes: index(data.quizzes?.quizzes),
    pdfQuizzes: index(data.quizzes?.official_pdf_practice),
    resources: index(data.resources?.resources),
    schedule: data.resources?.schedule_2026 ?? [],
    statistics: data.resources?.statistics ?? [],
  };
}
