import { pick, t } from '../i18n/i18n.js';
import { SEZAC_LESSONS } from '../logic/sezacRoutes.js';
import { esc } from './dom.js';
import { isSubjectTopicStudied, subjectTopicKey } from '../logic/topicProgress.js';
import { read, write } from '../services/storageService.js';
import { actions, assetLink, detail, externalLink, labelFor, languageName, pathFor, questionContent, subjectName, tx } from './practiceDom.js';

function syllabusSources(sourceIds, data, lang) {
  return actions(sourceIds.map((id) => {
    const source = data.sources.get(id);
    return externalLink(source?.url, [t('practice.source', lang), source?.year].filter(Boolean).join(' · '));
  }));
}

function evidenceLink(evidence, data, lang) {
  const source = data.sources.get(evidence?.source_id);
  const pages = evidence?.pages ?? [];
  const range = pages.length > 3 ? `${pages[0]}–${pages.at(-1)}` : pages.join(', ');
  const label = [t('practice.source', lang), range].filter(Boolean).join(' · ');
  return externalLink(source?.url, label, pages[0]);
}

function renderTopics(topicRows, data, track, lang, subjectTopics, selected, parent = null) {
  const children = topicRows.filter((topic) => topic.parent_topic_id === parent);
  if (!children.length) return '';
  return `<ul class="practice-topics">${children.map((topic) => {
    const title = esc(labelFor(topic, lang));
    const source = evidenceLink(topic.source, data, lang);
    const lesson = pick(data.lessons[topic.id], lang);
    const subjectTopic = subjectTopics.get(topic.id);
    const exercise = pick(subjectTopic?.study, lang);
    const key = subjectTopic ? subjectTopicKey(subjectTopic.id) : `topic:${track.id}:${topic.id}`;
    const studied = subjectTopic ? isSubjectTopicStudied(subjectTopic) : read(key) === true;
    const childTopics = renderTopics(topicRows, data, track, lang, subjectTopics, selected, topic.id);
    return `<li>
      <details id="curriculum-${esc(topic.id)}" class="practice-detail${lesson || exercise ? ' practice-study' : ' practice-topic'}"${selected === topic.id || (selected && selected.startsWith(topic.id + '.')) ? ' open' : ''}>
        <summary>${title}</summary>${lesson ? `<p>${esc(lesson.explanation)}</p>
        <div class="practice-study-example"><strong>${tx('studyExample', lang)}</strong><p>${esc(lesson.example)}</p></div>` : ''}
        ${exercise ? `<div class="practice-study-example" data-study-exercise><strong>${tx('studyHow', lang)}</strong><p>${esc(exercise)}</p></div>` : ''}
        ${actions([data.questionTopics.has(topic.id) ? `<a href="${pathFor(track.id, 'questions', topic.id)}">${tx('practiceTopic', lang)}</a>` : '',
          ...(subjectTopic?.relatedTopics ?? []).map((id) => `<a href="${pathFor(track.id, 'curricula', topic.subject_id, id)}">${esc(labelFor(data.topics.get(id), lang))}</a>`),
          source])}
        <label class="practice-option"><input type="checkbox" data-study-topic="${esc(key)}"${studied ? ' checked' : ''}>
          <span>${tx('studied', lang)}</span></label>
        ${childTopics}
      </details>
    </li>`;
  }).join('')}</ul>`;
}

export function curriculaView(data, track, lang, subjectId, selectedTopic, cardTopics = []) {
  const authors = data.reading?.authors ?? [];
  const subjectTopics = new Map(cardTopics.filter((topic) => topic.curriculumTopic).map((topic) => [topic.curriculumTopic, topic]));
  const subjects = subjectId ? [data.subjects.get(subjectId)] : [...data.subjects.values()];
  const html = `<p class="notice"><a href="${SEZAC_LESSONS}">${esc(t('boundary.learning', lang))}</a> · ${esc(t('boundary.learnDescription', lang))}</p><div class="practice-list">${subjects.map((subject) => {
    const format = subject.format ?? {};
    const topicRows = [...data.topics.values()].filter((topic) => topic.subject_id === subject.id);
    return `<details class="card practice-detail"${subjectId ? ' open' : ''}>
      <summary>${esc(labelFor(subject, lang))} <span class="meta">· ${topicRows.length}</span></summary>
      ${subject.coverage === 'format_only' ? `<p>${tx('formatOnly', lang)}</p>` : ''}
      ${subject.coverage === 'official_quantitative_syllabus_with_verbal_exam_observations' ? `<p>${tx('verbalObserved', lang)}</p>` : ''}
      ${lang === 'tr' && subject.notes_tr ? `<p>${esc(subject.notes_tr)}</p>` : ''}
      <dl class="practice-facts">
        ${detail(t('practice.points', lang), format.maximum_score)}
        ${detail(t('practice.minutes', lang), format.working_time_minutes)}
        ${detail(t('practice.verbal', lang) + ' · ' + t('practice.minutes', lang), format.section_durations_minutes?.verbal)}
        ${detail(t('practice.quantitative', lang) + ' · ' + t('practice.minutes', lang), format.section_durations_minutes?.quantitative)}
        ${detail(t('practice.optionCounts', lang), format.single_choice_options ?? format.mcq_option_counts?.join(' / '))}
      </dl>
      ${subject.id === 'foreign-languages' ? `<p>${tx('languagesAvailable', lang)} · ${esc(subject.document_languages_in_catalog.map((code) => languageName(code, lang)).join(', '))}</p>` : ''}
      ${renderTopics(topicRows, data, track, lang, subjectTopics, selectedTopic)}
      <details class="practice-detail"><summary>${tx('sources', lang)}</summary>
        ${syllabusSources([subject.curriculum_source_id, ...(subject.historical_curriculum_source_ids ?? [])], data, lang)}
        ${actions((format.sources ?? []).map((evidence) => evidenceLink(evidence, data, lang)))}
        ${actions(topicRows.filter((topic) => !data.lessons[topic.id]).map((topic) => {
          const source = data.sources.get(topic.source?.source_id);
          return externalLink(source?.url, labelFor(topic, lang), topic.source?.pages?.[0]);
        }))}
      </details>
      <div class="practice-exam-intro">
        ${[...data.exams.values()].some((exam) => exam.subject_id === subject.id)
          ? `<a class="btn" href="${pathFor(track.id, 'exams', subject.id)}">${tx('openExam', lang)}</a>`
          : `<button class="btn btn-quiet" type="button" disabled>${tx('examUnavailable', lang)}</button>`}
      </div>
    </details>`;
  }).join('')}</div>
  ${authors.length && (!subjectId || ['literature', 'georgian-language-literature'].includes(subjectId)) ? `<details class="card practice-detail practice-block"><summary>${tx('reading', lang)}</summary>
    <ul class="practice-topics">${authors.map((author) => `<li>
      <strong lang="ka">${esc(author.author.ka)}</strong>
      ${author.author.latn ? ` <span class="meta">${esc(author.author.latn)}</span>` : ''}
      ${lang === 'tr' && author.edition_or_scope_tr ? `<p>${esc(author.edition_or_scope_tr)}</p>` : ''}
      <ul class="practice-topics" lang="ka">${(author.indexed_works_ka ?? []).map((work) => `<li>${esc(work)}</li>`).join('')}</ul>
      ${actions((author.sources ?? []).map((evidence) => evidenceLink(evidence, data, lang)))}
    </li>`).join('')}</ul>
  </details>` : ''}`;
  return { html, mount(root) {
    const controller = new AbortController();
    root.addEventListener('change', (event) => {
      const input = event.target;
      if (input.matches('[data-study-topic]')) write(input.dataset.studyTopic, input.checked);
    }, { signal: controller.signal });
    const selected = selectedTopic && document.getElementById(`curriculum-${selectedTopic}`);
    if (selected) requestAnimationFrame(() => {
      if (selected.isConnected) { selected.scrollIntoView({ block: 'start' }); selected.querySelector('summary')?.focus({ preventScroll: true }); }
    });
    return () => controller.abort();
  } };
}

function statDetail(row, lang) {
  const threshold = row.equalised_competency_threshold;
  return `<dl class="practice-facts stat-facts">
    ${detail(t('practice.points', lang), row.stated_exam_max_score)}
    ${detail(t('practice.passed', lang), row.passed_pct == null ? null : `${row.passed_pct}%`)}
    ${detail(t('practice.equalisedThreshold', lang), threshold && `${threshold.operator} ${threshold.value}`)}
  </dl>
  <div class="practice-stat-grid">${row.variants.map((v) => `<div class="practice-variant">
    ${v.variant ? `<strong>${tx('variant', lang)} ${esc(v.variant)}</strong>` : ''}
    <dl class="practice-facts stat-facts">
      ${detail(t('practice.candidates', lang), v.candidate_count)}
      ${detail(t('practice.passedCount', lang), v.passed_count)}
      ${detail(t('practice.passed', lang), v.passed_pct == null ? null : `${v.passed_pct}%`)}
      ${detail(t('practice.mean', lang), v.mean_raw_score)}
      ${detail(t('practice.meanPercent', lang), v.mean_score_as_pct_of_max)}
      ${detail(t('practice.highest', lang), v.highest_observed_score)}
      ${detail(t('practice.highestCandidates', lang), v.candidates_with_highest_observed_score)}
      ${detail(t('practice.rawThreshold', lang), v.variant_passing_raw_score)}
    </dl></div>`).join('')}</div>`;
}

export function resourcesView(data, lang, languageName, statisticsOnly) {
  if (statisticsOnly) return `<section class="practice-block stats-section" id="student-statistics"><h2>${tx('statistics', lang)}</h2>
    <div class="practice-list">${data.statistics.map((report) => `<details class="card practice-detail">
      <summary>${esc(report.year)}</summary>
      ${actions([externalLink(report.url, t('practice.source', lang))])}
      ${report.subjects.map((row) => `<details class="practice-detail practice-stat-subject">
        <summary>${esc(subjectName(data, row.subject_id, lang))} · ${esc(languageName(row.exam_language, lang))}</summary>
        ${statDetail(row, lang)}</details>`).join('')}
    </details>`).join('')}</div>
  </section>`;
  const resources = [...data.resources.values()];
  return `<section class="practice-block"><h2>${tx('officialResources', lang)}</h2><div class="practice-list resource-cards">${resources.map((resource) => {
    const kind = t(`practice.${resource.kind}`, lang);
    const name = resource.subject_id ? `${kind} · ${subjectName(data, resource.subject_id, lang)}` : kind;
    const metadata = [resource.year ?? resource.edition_year_in_path, resource.publisher, resource.edition_date].filter(Boolean);
    return `<article class="card"><h2>${externalLink(resource.url, name) || esc(name)}</h2>
      <p class="meta">${esc(metadata.join(' · '))}</p></article>`;
  }).join('')}</div></section>
  <section class="practice-block"><h2>${tx('schedule', lang)}</h2>
    ${actions([...new Set(data.schedule.map((row) => row.source_id))].map((id) => externalLink(data.resources.get(id)?.url, t('practice.source', lang))))}
    <ul class="practice-list">${data.schedule.map((row) => `<li class="card">
      <h3>${esc(subjectName(data, row.subject_id, lang))}</h3>
      <dl class="practice-facts">
        ${detail(t('practice.language', lang), languageName(row.reported_language, lang))}
        ${detail(t('practice.date', lang), row.date)}
        ${detail(t('practice.sessions', lang), row.sessions?.join(', '))}
      </dl></li>`).join('')}</ul>
  </section>`;
}

export function originalQuestion(raw, data, lang, selectedLanguage) {
  const q = questionContent(raw, data, selectedLanguage || lang, lang);
  const answer = q.options?.find((option) => option.id === q.correct_option_id);
  const meta = [subjectName(data, q.subject_id, lang), ...q.topic_ids.map((id) => labelFor(data.topics.get(id), lang))];
  return `<li class="card">
    <p class="meta">${esc(meta.filter(Boolean).join(' · '))}</p>
    <p class="meta">${esc(languageName(q.language, lang))}${q.language !== raw.language
      ? ` · ${tx('translation', lang)} · ${tx('originalLanguage', lang, { language: languageName(raw.language, lang) })}` : ''}</p>
    ${q.supportHint ? `<p class="meta">${tx('readTarget', lang)}</p>` : ''}
    <h3 lang="${esc(q.language)}">${esc(q.prompt)}</h3>
    <ol lang="${esc(q.language)}" type="A">${q.options.map((o) => `<li>${esc(o.text)}</li>`).join('')}</ol>
    <details class="practice-detail"><summary>${tx('solution', lang)}</summary>
      <p lang="${esc(q.language)}"><strong>${esc(answer?.text)}</strong></p>
      <p lang="${esc(q.explanationLanguage)}">${esc(q.explanation)}</p>
      ${actions([evidenceLink(q.alignment_source, data, lang) ||
        externalLink(q.alignment_source?.url, t('practice.source', lang), q.alignment_source?.pages?.[0])])}
    </details>
  </li>`;
}

export function referencedQuestion(q, track, data, lang) {
  const { paper_asset_id, paper_pdf_page, scoring_asset_id, scoring_pdf_page, year, exam_variant } = q.source;
  const meta = [subjectName(data, q.subject_id, lang), year, languageName(q.language, lang), exam_variant,
    ...q.topic_ids.map((id) => labelFor(data.topics.get(id), lang))];
  return `<li class="card">
    <h3>${tx('question', lang, { n: q.question_number })}</h3>
    <p class="meta">${esc(meta.filter(Boolean).join(' · '))}</p>
    ${q.question_type === 'open_response' ? `<p>${tx('openResponse', lang)}</p>` : ''}
    ${actions([
      assetLink(data.assets.get(paper_asset_id), 'examPaper', lang, paper_pdf_page),
      assetLink(data.assets.get(scoring_asset_id), 'scoringKey', lang, scoring_pdf_page),
      `<a href="${pathFor(track.id, 'exam', q.source.exam_id)}">${tx('examDetails', lang)}</a>`,
    ])}
    ${q.correct_option_position != null || q.scoring_rule === 'full_credit_for_all_candidates' ? `<details class="practice-detail">
      <summary>${tx('solution', lang)}</summary>
      <p>${q.correct_option_position == null ? tx('fullCredit', lang) : `${tx('correctAnswer', lang)} ${esc(q.choice_labels?.[q.correct_option_position - 1] ?? q.correct_option_position)}`}</p>
    </details>` : ''}
  </li>`;
}
