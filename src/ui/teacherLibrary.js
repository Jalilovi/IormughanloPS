import { t } from '../i18n/i18n.js';
import { esc } from './dom.js';
import { actions, detail, externalLink, filteredList, languageName, optionField, pathFor, subjectName, tx } from './practiceDom.js';
import { quizView } from './practiceAttempt.js';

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
          row.answers && `<a class="btn" href="${pathFor(track.id, 'teacher-quiz', row.id)}">${tx('startExam', lang)}</a>`,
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
  function sourced(caption, value, url) {
    return `<div><dt>${esc(caption)}</dt><dd>${value == null ? esc(missing) : esc(value)}
      ${value == null || !url ? '' : externalLink(url, t('practice.source', lang))}</dd></div>`;
  }
  const years = [...new Set(data.teacherStats.map((row) => row.year))];
  return `<section class="practice-block stats-section" id="teacher-statistics"><h2>${esc(label('stats', lang))}</h2>
    <p>${esc(label('scope', lang))}</p>${data.teacherStats.some((row) => row.scope === 'historical') ? `<p class="meta">${esc(label('historical', lang))}</p>` : ''}
    ${years.map((year) => `<section class="stat-year"><h3>${esc(year)}</h3><ul class="practice-list resource-cards">${data.teacherStats.filter((row) => row.year === year).map((row) => {
      const threshold = row.threshold;
      const points = threshold?.points == null ? (threshold?.percent == null ? null : `≥ ${threshold.percent}%`) : `≥ ${threshold.points} / ${threshold.max}`;
      const derived = row.rate == null && row.passed != null && row.participants > 0;
      const rate = derived ? row.passed / row.participants * 100 : row.rate;
      const different = (url) => url !== row.source ? url : null;
      return `<li class="card stat-card"><h4>${esc(branchName(row.branch, data, lang))}</h4>
        <dl class="practice-facts stat-facts">
          ${sourced(t('practice.candidates', lang), row.participants, different(row.participantsSource))}
          ${sourced(label('threshold', lang), points, different(threshold?.source))}
          ${sourced(t('practice.passed', lang), rate == null ? null : `${decimal.format(rate)}%`, different(row.rateSource))}
        </dl>
        ${derived ? `<p class="meta">${esc(label('calculated', lang))} ${row.passed} ÷ ${row.participants} × 100</p>` : ''}
        <div class="meta stat-source">${externalLink(row.source, t('practice.source', lang))}</div>
      </li>`;
    }).join('')}</ul></section>`).join('')}</section>`;
}

export function azerbaijaniResources(data, lang) {
  return `<section class="practice-block" id="az-resources"><h2>${esc(label('azResources', lang))}</h2>
    <p>${esc(label('azScope', lang))}</p>
    <ul class="practice-list resource-cards">${data.azResources.map((row) => `<li class="card"><p class="meta">${esc(row.publisher)}</p>
      <h3>${externalLink(row.url, label(row.key, lang))}</h3>
      <p>${esc(label(row.key + 'Use', lang))}</p></li>`).join('')}</ul></section>`;
}
