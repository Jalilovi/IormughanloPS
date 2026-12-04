import { loadContent } from './contentService.js';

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
      translations: 'question-translations.json',
      lessons: 'general-skills-lessons.json',
      sourcePractice: 'source-practice.json',
      verifiedKeys: 'verified-exam-keys.json',
      teacherCatalog: '../teacher-catalog.json',
      teacherStats: '../teacher-statistics.json',
      azResources: '../az-resources.json',
    },
  },
];

const requests = new Map();
export const practiceCatalog = catalog;

async function readDataset(track, key) {
  const path = `data/${track.id}/${track.datasets[key]}`;
  if (!requests.has(path)) {
    const pending = loadContent(path).catch((error) => {
      requests.delete(path);
      throw error;
    });
    requests.set(path, pending);
  }
  return requests.get(path);
}

const index = (rows = []) => new Map(rows.map((row) => [row.id, row]));

export async function getPracticeData(track, keys) {
  const files = [...keys];
  if (track.datasets.verifiedKeys && (keys.includes('bank') || keys.includes('quizzes'))) files.push('verifiedKeys');
  const data = Object.fromEntries(await Promise.all(files.filter((key) => track.datasets[key])
    .map(async (key) => [key, await readDataset(track, key)])));
  const verified = new Map((data.verifiedKeys ?? []).map((row) => [row.exam_id, row]));
  const references = (data.bank?.official_exam_references ?? []).flatMap((record) => {
    const key = verified.get(record.exam_id);
    if (!key) return record.items;
    return record.items.map((question) => {
      const position = key.choice_labels.indexOf(key.answers_in_question_order[question.question_number - 1]) + 1;
      return position && key.scoring_asset_id === question.source.scoring_asset_id ? {
        ...question,
        correct_option_position: position,
        choice_labels: key.choice_labels,
        source: { ...question.source, scoring_pdf_page: key.scoring_pdf_page },
      } : question;
    });
  });
  const scoredPdfs = data.quizzes?.official_pdf_practice ?? [];
  const additional = data.quizzes ? (data.verifiedKeys ?? []).flatMap((key) => {
    const exam = data.archive?.exams.find((row) => row.id === key.exam_id);
    if (!exam || !exam.paper_asset_id || !exam.scoring_asset_ids.includes(key.scoring_asset_id) ||
      scoredPdfs.some((quiz) => quiz.exam_id === exam.id)) return [];
    return [{
      id: `pdf-${exam.id}`, mode: 'official_pdf_practice', exam_id: exam.id, subject_id: exam.subject_id,
      year: exam.year, language: exam.exam_language, paper_asset_id: exam.paper_asset_id, scoring_asset_id: key.scoring_asset_id,
      usable_question_ids: key.answers_in_question_order.map((_, i) => `${exam.id}-q${i + 1}`),
      full_credit_question_ids: [],
    }];
  }) : [];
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
    questionTopics: new Set([...(data.bank?.original_practice ?? []), ...references].flatMap((row) => row.topic_ids)),
    quizzes: index(data.quizzes?.quizzes),
    pdfQuizzes: index([...scoredPdfs, ...additional]),
    sourcePacks: index(data.sourcePractice?.packs),
    sourceDocuments: data.sourcePractice?.documents ?? [],
    resources: index(data.resources?.resources),
    translations: data.translations ?? {},
    lessons: data.lessons ?? {},
    schedule: data.resources?.schedule_2026 ?? [],
    statistics: data.resources?.statistics ?? [],
    teacherExams: data.teacherCatalog?.exams ?? [],
    teacherIndexes: data.teacherCatalog?.indexes ?? [],
    teacherStats: data.teacherStats ?? [],
    azResources: data.azResources ?? [],
  };
}
