import { t } from '../i18n/i18n.js';
import { esc } from './dom.js';
import { actions, detail, externalLink, filteredList, languageName, optionField, pathFor, subjectName, tx } from './practiceDom.js';
import { quizView, sheetView } from './practiceAttempt.js';

const branchName = (branch, data, lang) => data.subjects.has(branch) ? subjectName(data, branch, lang) : t(`teacher.branch.${branch}`, lang);
const label = (key, lang) => t(`teacher.${key}`, lang);
const sessionName = (session, lang) => session === 'standard' ? '' : label(session, lang);

export function teacherCatalog(track, data, lang) {
  const items = [...data.teacherExams].sort((a, b) => b.year - a.year || b.session.localeCompare(a.session));
  const options = (key, rows) => optionField(key, rows, lang);
  const years = [...new Set(items.map((row) => row.year))];
  const branches = [...new Set(items.map((row) => row.branch))].map((id) => [id, branchName(id, data, lang)])
    .sort((a, b) => a[1].localeCompare(b[1], lang));
  const languages = [...new Set(items.map((row) => row.language))].map((code) => [code, languageName(code, lang)]);
  const listing = filteredList({
    controls: options('year', years.map((year) => [year, year])) + options('subject', branches) + options('language', languages),
    items,
    matches: (row, opt) => (!opt.year || Number(opt.year) === row.year)
      && (!opt.subject || opt.subject === row.branch) && (!opt.language || opt.language === row.language),
    lang,
    render(row) {
      const meta = [row.year, sessionName(row.session, lang), languageName(row.language, lang), row.variant].filter(Boolean).join(' · ');
      return `<li class="card"><h2>${esc(branchName(row.branch, data, lang))}</h2>
        <p class="teacher-meta meta">${esc(meta)}</p>
        ${actions([
          `<a class="btn" href="${pathFor(track.id, 'teacher-sheet', row.id)}">${tx('startExam', lang)}</a>`,
          externalLink(row.paper, t('practice.examPaper', lang)),
          externalLink(row.marking, row.markingKind === 'answers' ? label('answerKey', lang) : t('practice.scoringKey', lang)),
          ...row.related.map((doc) => externalLink(doc.url, doc.kind === 'extra' ? label('extra', lang) : t(`practice.${doc.kind}`, lang))),
        ])}</li>`;
    },
  });
  return { ...listing, html: `<p>${esc(label('intro', lang))}</p>
    <p><a href="${pathFor(track.id, 'resources', 'teachers')}">${esc(label('stats', lang))}</a></p>${listing.html}
    <details class="practice-block practice-detail"><summary>${esc(label('indexes', lang))}</summary>
      ${actions(data.teacherIndexes.map((entry) => externalLink(entry.url, [entry.year, sessionName(entry.session, lang)].filter(Boolean).join(' · '))))}
    </details>` };
}

export function teacherSheet(row, track, data, lang) {
  const assets = new Map([['paper', { url: row.paper }], ['marking', { url: row.marking }]]);
  const rubrics = [];
  const audio = [];
  for (const [index, doc] of (row.related ?? []).entries()) {
    const key = `related-${index}`;
    assets.set(key, { url: doc.url });
    if (doc.kind === 'audio') audio.push(key);
    else if (doc.kind !== 'extra') rubrics.push(key);
  }
  const title = `${branchName(row.branch, data, lang)} · ${row.year}`;
  const exam = {
    id: row.id, exam_language: row.language, subject_id: row.branch, paper_asset_id: 'paper',
    scoring_asset_ids: row.markingKind === 'answers' ? ['marking'] : [],
    listening_audio_asset_ids: audio, writing_rubric_asset_ids: row.markingKind === 'answers' ? rubrics : ['marking', ...rubrics],
    verifiedAnswers: row.answers, choiceLabels: row.choiceLabels, allowMore: true,
    officialLinks: actions([
      externalLink(row.paper, t('practice.examPaper', lang)),
      externalLink(row.marking, t(row.markingKind === 'answers' ? 'teacher.answerKey' : 'practice.rubric', lang)),
      ...rubrics.map((id) => externalLink(assets.get(id).url, t('practice.rubric', lang))),
    ]),
  };
  const view = sheetView(exam, track, { ...data, assets, references: new Map() }, lang);
  return { title, view: { ...view, html: `<p class="meta">${esc(languageName(row.language, lang))}${row.variant ? ' · ' + esc(row.variant) : ''}</p>
    ${row.answers?.length ? `<p class="notice">${esc(label('subset', lang))}</p>` : ''}${view.html}` } };
}

export function teacherQuiz(row, track, data, lang) {
  const questions = row.answers.map((answer, index) => ({
    id: `${row.id}-q${index + 1}`, question_number: index + 1, language: row.language, score_points: 1,
    choice_labels: row.choiceLabels, correct_option_position: row.choiceLabels.indexOf(answer) + 1,
  }));
  const title = `${branchName(row.branch, data, lang)} · ${row.year}`;
  const quiz = { id: row.id, year: row.year, labels: { [lang]: title },
    usable_question_ids: questions.map((q) => q.id), paper_asset_id: 'paper', scoring_asset_id: 'marking' };
  const view = quizView(quiz, track, {
    ...data,
    assets: new Map([['paper', { url: row.paper }], ['marking', { url: row.marking }]]),
    references: new Map(questions.map((q) => [q.id, q])),
  }, lang);
  return { title, view: { ...view, html: `<p class="notice">${esc(label('subset', lang))}</p>${view.html}` } };
}

export function teacherStatistics(data, lang) {
  const missing = label('noData', lang);
  const decimal = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 });
  const items = [...data.teacherStats].sort((a, b) => b.year - a.year);
  const columns = [
    tx('year', lang), tx('subject', lang), esc(label('examType', lang)), esc(label('registered', lang)),
    esc(label('sat', lang)), esc(label('threshold', lang)), esc(label('passedCount', lang)), tx('passed', lang), tx('source', lang),
  ];
  const cell = (value, url) => `${value == null ? esc(missing) : esc(value)} ${value == null || !url ? '' : externalLink(url, t('practice.source', lang))}`;
  const renderRows = (rows) => rows.map((row) => {
      const threshold = row.threshold;
      const points = threshold?.points == null ? (threshold?.percent == null ? null : `≥ ${threshold.percent}%`) :
        `≥ ${threshold.points}${threshold.max ? ` / ${threshold.max}` : ''} ${t('practice.points', lang)}`;
      const derived = row.rate == null && row.passed != null && row.participants > 0 && !row.participantsLowerBound;
      const rate = derived ? row.passed / row.participants * 100 : row.rate;
      const different = (url) => url !== row.source ? url : null;
      const type = row.type ?? (row.scope === 'historical' ? 'historical' : row.branch === 'basic' ? 'professional' : 'subjectExam');
      const values = [esc(row.year), esc(branchName(row.branch, data, lang)), esc(label(`type.${type}`, lang)),
        cell(row.registered == null ? null : `${row.registeredLowerBound ? '> ' : ''}${decimal.format(row.registered)}`, different(row.registeredSource)),
        cell(row.participants == null ? null : `${row.participantsLowerBound ? '> ' : ''}${decimal.format(row.participants)}`, different(row.participantsSource)),
        cell(points, different(threshold?.source)), cell(row.passed, different(row.passedSource)),
        cell(rate == null ? null : `${decimal.format(rate)}%`, different(row.rateSource)) +
          (derived ? `<small> ${row.passed} ÷ ${row.participants} × 100</small>` : ''),
        externalLink(row.source, t('practice.source', lang))];
      return `<tr>${values.map((value, index) => `<td><span class="stats-mobile-label" aria-hidden="true">${columns[index]}</span><span>${value}</span></td>`).join('')}</tr>`;
    }).join('');
  const years = [...new Set(items.map((row) => row.year))];
  const branches = [...new Set(items.map((row) => row.branch))].map((id) => [id, branchName(id, data, lang)]);
  return {
    html: `<section class="practice-block stats-section" id="teacher-statistics"><h2>${esc(label('stats', lang))}</h2>
      <p>${esc(label('scope', lang))}</p><p class="meta">${esc(label('historical', lang))}</p>
      <div class="practice-filters">${optionField('year', years.map((year) => [year, year]), lang)}${optionField('subject', branches, lang)}</div>
      <div class="teacher-stats-wrap"><table class="teacher-stats-table" role="table"><thead><tr>${columns.map((title) => `<th scope="col">${title}</th>`).join('')}</tr></thead>
      <tbody data-teacher-stat-rows>${renderRows(items)}</tbody></table></div><p data-empty-stats role="status" hidden>${tx('noResults', lang)}</p></section>`,
    mount(root) {
      const year = root.querySelector('#teacher-statistics [data-filter="year"]');
      const subject = root.querySelector('#teacher-statistics [data-filter="subject"]');
      const rows = root.querySelector('[data-teacher-stat-rows]');
      const empty = root.querySelector('[data-empty-stats]');
      function filter() {
        const matches = items.filter((row) => (!year.value || row.year === Number(year.value)) && (!subject.value || row.branch === subject.value));
        rows.innerHTML = renderRows(matches);
        empty.hidden = matches.length > 0;
      }
      year.addEventListener('change', filter);
      subject.addEventListener('change', filter);
      filter();
    },
  };
}

export function azerbaijaniResources(data, lang) {
  return `<section class="practice-block" id="az-resources"><h2>${esc(label('azResources', lang))}</h2>
    <p>${esc(label('azScope', lang))}</p>
    <ul class="practice-list resource-cards">${data.azResources.map((row) => `<li class="card"><p class="meta">${esc(row.publisher)}</p>
      <h3>${externalLink(row.url, label(row.key, lang))}</h3>
      <p>${esc(label(row.key + 'Use', lang))}</p></li>`).join('')}</ul></section>`;
}
