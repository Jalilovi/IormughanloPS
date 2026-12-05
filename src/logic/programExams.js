// Standard 2026 forms checked against NAEC's booklets and marking documents.
const forms = {
  georgian: { paper: 51, last: 12, choices: [[2, 11, 4]] },
  math: { paper: 85, last: 41, choices: [[1, 37, 4]] },
  history: { paper: 89, last: 38, choices: [[1, 35, 4]] },
  chemistry: { paper: 96, last: 40, choices: [[1, 30, 4]] },
  civics: { paper: 98, last: 29, choices: [[1, 24, 4]], extra: [['30.1', 4], ['30.2', 4], ['30.3', 0]] },
  biology: { paper: 100, last: 48, choices: [[1, 38, 4]] },
  art: { paper: 106, last: 42, choices: [[1, 22, 4]] },
  geography: { paper: 108, last: 30, choices: [[1, 21, 4], [23, 23, 4]] },
  literature: { paper: 110, last: 26, choices: [[1, 20, 4]] },
  physics: { paper: 112, last: 41, choices: [[1, 35, 5]] },
};
const foreignPapers = { en: 62, de: 75, fr: 78, ru: 81 };
const englishLetters = 'ABCDEFGHIJKLMN';
const russianLetters = ['АБВГ', 'АБВГДЕ', 'АБВГ', 'АБВГДЕЖЗИКЛМНО', 'АБВГ', 'АБВГДЕЖЗ'];
const georgian = 'აბგდე';
const rows = (count, make) => Array.from({ length: count }, (_, i) => make(i + 1));

export const programHandbook = 'https://edu.aris.ge/news/wp-content/uploads/2026/04/ცნობარი_2026_8.pdf';
export const naecTimes = 'https://www.naec.ge/uploads/postData/2026/შეფასების კრიტერიუმები და მაქსიმალური ქულები/ერთიანი ეროვნული გამოცდები -  მაქსიმალური ქულები და დრო.pdf';

function languageRows(language) {
  return [8, 8, 8, 12, 12, 6].flatMap((count, i) => {
    const options = language === 'ru' ? russianLetters[i] : englishLetters.slice(0, [4, 6, 4, 14, 4, 8][i]);
    return rows(count, (n) => ({ label: `${i + 1}.${n}`, type: [...options] }));
  }).concat({ label: '7', type: 'written' });
}

export function allowedExamLanguages(catalog, programCode) {
  return catalog.foreignLanguageOverrides[programCode] ?? catalog.defaultLanguages;
}

export function timedExamFor(data, subject, language = 'ka') {
  const foreign = subject.id === 'foreign_language';
  const form = forms[subject.id];
  const paper = foreign ? foreignPapers[language] : form?.paper;
  if (!paper || !subject.durationMin) return null;
  const exam = [...data.exams.values()].find((entry) => entry.paper_asset_id === `naec-2026-asset-${paper}`);
  if (!exam || !data.assets.has(exam.paper_asset_id) || !exam.scoring_asset_ids.some((id) => data.assets.has(id)) ||
    (foreign && !exam.listening_audio_asset_ids.some((id) => data.assets.has(id)))) return null;
  const answerRows = foreign ? languageRows(language) : rows(form.last, (n) => {
    const range = form.choices.find(([first, last]) => n >= first && n <= last);
    return { label: String(n), type: range ? [...georgian.slice(0, range[2])] : 'written' };
  }).concat((form.extra ?? []).map(([label, count]) => ({ label, type: count ? [...georgian.slice(0, count)] : 'written' })));
  return { exam, rows: answerRows, durationMin: subject.durationMin };
}
