import { esc } from './dom.js';
import { t } from '../i18n/i18n.js';
import { getPracticeData, practiceCatalog } from '../services/practiceData.js';
import { getSubjects, getTopics } from '../services/dataService.js';
import { examAssetLinks, quizQuestions, quizView, sheetView } from './practiceAttempt.js';
import { mountPaper, paperDocuments, paperPanel } from './paperReader.js';
import { actions, externalLink, filteredList, labelFor, languageName, optionField, pathFor, subjectName, tx } from './practiceDom.js';
import { curriculaView, originalQuestion, referencedQuestion, resourcesView } from './practiceLibrary.js';
import { azerbaijaniResources, teacherCatalog, teacherQuiz, teacherSheet, teacherStatistics } from './teacherLibrary.js';
import { savedButton } from './savedItems.js';
import { sourceCatalogue, sourceItem, sourceItemView, sourcePackLink, sourcePackView } from './sourcePractice.js';
import { renderSimulation } from './renderSimulation.js';
import { timedExamFor } from '../logic/programExams.js';

const sections = ['quizzes', 'exams', 'questions', 'source-questions', 'curricula', 'resources', 'teachers'];
const datasets = {
  quizzes: ['curriculum', 'quizzes', 'archive', 'bank', 'translations', 'sourcePractice'],
  exams: ['curriculum', 'archive'],
  questions: ['curriculum', 'archive', 'bank', 'translations'],
  'source-questions': ['quizzes', 'archive', 'sourcePractice'],
  curricula: ['curriculum', 'lessons', 'bank', 'archive'],
  resources: ['curriculum', 'resources', 'teacherStats', 'azResources'],
  teachers: ['curriculum', 'teacherCatalog'],
  'teacher-quiz': ['curriculum', 'teacherCatalog'],
  'teacher-sheet': ['curriculum', 'teacherCatalog'],
  quiz: ['curriculum', 'quizzes', 'bank', 'archive', 'translations', 'sourcePractice'],
  exam: ['curriculum', 'archive', 'quizzes'],
  sheet: ['curriculum', 'archive', 'bank'],
  'simulation-exam': ['curriculum', 'archive'],
};

function page(title, lang, content, track, section) {
  const view = typeof content === 'string' ? { html: content } : content;
  const nav = track ? `<nav aria-label="${tx('catalog', lang)}" class="practice-nav">
    <a href="${pathFor()}">${tx('catalog', lang)}</a>
    ${sections.map((key) => `<a href="${pathFor(track.id, key)}"${key === section ? ' aria-current="page"' : ''}>${tx(key, lang)}</a>`).join('')}
  </nav>` : '';
  return { ...view, html: `<div class="container page practice-page">${nav}<h1>${esc(title)}</h1>${view.html}</div>` };
}

const sorted = (values) => [...new Set(values)].sort();
const linkTo = (track, section, id, label) => `<a href="${pathFor(track.id, section, id)}">${label}</a>`;

function subjectField(rows, data, lang) {
  const ids = sorted(rows.flatMap((row) => row.subject_ids ?? [row.subject_id]).filter(Boolean));
  return optionField('subject', ids.map((id) => [id, subjectName(data, id, lang)]), lang);
}

function languageField(rows, lang) {
  const languages = sorted(rows.flatMap((row) => row.languages ?? [row.exam_language ?? row.language]).filter(Boolean));
  return optionField('language', languages.map((code) => [code, languageName(code, lang)]), lang);
}

function yearField(rows, lang) {
  const years = sorted(rows.map((row) => row.year).filter(Boolean)).reverse();
  return optionField('year', years.map((year) => [year, year]), lang);
}

function filterRow(row, options) {
  return (!options.subject || (row.subject_ids ?? [row.subject_id]).includes(options.subject))
    && (!options.language || (row.languages ?? [row.exam_language ?? row.language]).includes(options.language))
    && (!options.year || String(row.year) === options.year);
}

function examTitle(exam, data, lang) {
  return `${subjectName(data, exam.subject_id, lang)} · ${exam.year}`;
}

function examMeta(exam, lang) {
  if (!exam) return '';
  const items = [
    languageName(exam.exam_language, lang),
    exam.session ? t(`practice.${exam.session}`, lang) : '',
    exam.variant ? `${t('practice.variant', lang)} ${exam.variant}` : '',
  ];
  return `<p class="meta">${esc(items.filter(Boolean).join(' · '))}</p>`;
}

function archiveView(track, data, lang, selectedSubject) {
  const exams = [...data.exams.values()].sort((a, b) => b.year - a.year);
  const listing = filteredList({
    controls: yearField(exams, lang) + subjectField(exams, data, lang) + languageField(exams, lang),
    items: exams, matches: filterRow, lang,
    initial: { subject: selectedSubject },
    render: (exam) => `<li class="card">
      <h2>${linkTo(track, 'exam', exam.id, esc(examTitle(exam, data, lang)))}</h2>
      ${examMeta(exam, lang)}
      ${!exam.paper_asset_id ? `<p class="meta">${tx('missingPaper', lang)}</p>` : ''}
      ${examAssetLinks(exam, data, lang)}
      ${actions([linkTo(track, 'sheet', exam.id, tx('openSheet', lang))])}
    </li>`,
  });
  const indexes = actions(Object.entries(data.examIndexes ?? {}).map(([year, row]) => externalLink(row.index_url, year)));
  return { ...listing, html: listing.html + (indexes ? `<section class="practice-block"><h2>${tx('archiveIndexes', lang)}</h2>${indexes}</section>` : '') };
}

function quizCatalogView(track, data, lang) {
  const originals = [...data.quizzes.values()].map((quiz) => {
    const translated = quiz.question_ids.some((id) => data.translations[id]?.ka?.prompt)
      && quiz.question_ids.every((id) => data.questions.get(id)?.language === 'ka' || data.translations[id]?.ka?.prompt);
    return translated ? { ...quiz, languages: [...new Set([...quiz.languages, 'ka'])] } : quiz;
  });
  if (lang === 'ka') originals.sort((a, b) => Number(b.languages.includes('ka')) - Number(a.languages.includes('ka')));
  const items = [...originals, ...data.pdfQuizzes.values()];
  return filteredList({
    controls: optionField('mode', [
      ['original_practice', t('practice.quizPractice', lang)],
      ['official_pdf_practice', t('practice.pdfPractice', lang)],
    ], lang, 'quizMode') + subjectField(items, data, lang) + languageField(items, lang),
    items,
    matches: (row, options) => filterRow(row, options) && (!options.mode || row.mode === options.mode),
    lang,
    render: (quiz) => {
      const pdf = Boolean(quiz.usable_question_ids);
      const exam = pdf ? data.exams.get(quiz.exam_id) : null;
      const title = exam ? examTitle(exam, data, lang) : labelFor(quiz, lang);
      const count = quizQuestions(quiz, data).length;
      return `<li class="card">
        <h2>${linkTo(track, 'quiz', quiz.id, esc(title))}</h2>
        <p class="meta">${tx(pdf ? 'pdfPractice' : 'quizPractice', lang)} · ${tx('questionsCount', lang, { n: count })}
          ${quiz.time_limit_seconds ? ` · ${Math.ceil(quiz.time_limit_seconds / 60)} ${tx('minutes', lang)}` : ''}</p>
        ${pdf ? examMeta(exam, lang) : `<p class="meta">${esc(quiz.languages.map((code) => languageName(code, lang)).join(', '))}</p>`}
        ${data.sourcePacks.has(quiz.id) ? `<p>${sourcePackLink(track, data, quiz, lang)}</p>` : ''}
      </li>`;
    },
  });
}

function bankView(track, data, lang, selectedTopic) {
  const originals = [...data.questions.values()].map((q) => {
    return data.translations[q.id]?.ka?.prompt ? { ...q, languages: [q.language, 'ka'] } : q;
  });
  if (lang === 'ka') originals.sort((a, b) => Number(b.language === 'ka') - Number(a.language === 'ka'));
  const items = [...originals, ...data.references.values()];
  const topicIds = sorted(items.flatMap((question) => question.topic_ids));
  return filteredList({
    controls: optionField('mode', [
      ['original_practice', t('practice.original', lang)],
      ['official_exam_reference', t('practice.official', lang)],
    ], lang) + subjectField(items, data, lang) + languageField(items, lang)
      + optionField('topic', topicIds.map((id) => [id, `${subjectName(data, data.topics.get(id)?.subject_id, lang)} · ${labelFor(data.topics.get(id), lang)}`]), lang),
    items,
    initial: { topic: selectedTopic },
    matches: (row, options) => filterRow(row, options) && (!options.mode || row.source_type === options.mode)
      && (!options.topic || row.topic_ids.includes(options.topic)),
    lang,
    render: (row, options) => row.source ? referencedQuestion(row, track, data, lang) : originalQuestion(row, data, lang, options.language),
  });
}

export async function renderPractice(lang, segments) {
  const [trackId, section, encodedId, encodedTopic] = segments;
  const title = (key) => t(`practice.${key}`, lang);
  if (!segments.length) {
    const descriptions = ['catalogQuizzes', 'catalogExams', 'catalogQuestions', 'catalogSourceQuestions', 'catalogCurricula', 'catalogResources', 'catalogTeachers'];
    return page(title('catalog'), lang, `<div class="practice-list">
      ${practiceCatalog.map((track) => `<section class="card">
        <h2>${esc(track.name)}</h2><p>${tx(track.description, lang)}</p>
        <p><a class="btn" href="${pathFor(track.id, 'simulation')}">${esc(t('sim.title', lang))}</a></p>
        <div class="practice-catalog">${sections.map((section, i) => `<a class="card" href="${pathFor(track.id, section)}">
          <h3>${tx(section, lang)}</h3><p class="meta">${tx(descriptions[i], lang)}</p>
        </a>`).join('')}</div>
      </section>`).join('')}</div>`);
  }
  const track = practiceCatalog.find((row) => row.id === trackId);
  if (track && section === 'simulation' && (segments.length === 2 || (segments.length === 3 && encodedId === 'general-skills'))) {
    return renderSimulation(lang, track, encodedId === 'general-skills');
  }
  const missing = () => page(title('catalog'), lang, `<p class="notice">${tx('notFound', lang)}</p>`, track);
  if (!track || segments.length > 4 || (encodedTopic && !['curricula', 'source-questions'].includes(section)) ||
    (section && !Object.hasOwn(datasets, section))) return missing();
  const selected = section || 'quizzes';
  let id;
  let topic;
  try { id = encodedId && decodeURIComponent(encodedId); topic = encodedTopic && decodeURIComponent(encodedTopic); } catch { return missing(); }
  try {
    const [data, subjectTopics] = await Promise.all([getPracticeData(track, datasets[selected]), selected === 'curricula' ? getTopics() : []]);
    switch (selected) {
      case 'quizzes': return page(title('quizzes'), lang, quizCatalogView(track, data, lang), track, selected);
      case 'exams': return id && !data.subjects.has(id) ? missing() : page(title('exams'), lang, archiveView(track, data, lang, id), track, selected);
      case 'questions': {
        if (id && !data.topics.has(id)) return missing();
        const view = bankView(track, data, lang, id);
        const link = `<p><a href="${pathFor(track.id, 'source-questions')}">${tx('source-questions', lang)}</a></p>`;
        return page(title('questions'), lang, { ...view, html: link + view.html }, track, selected);
      }
      case 'source-questions': {
        if (!id) return page(title(selected), lang, sourceCatalogue(track, data, lang), track, selected);
        const pack = data.sourcePacks.get(id);
        const quiz = data.quizzes.get(id);
        if (!pack || !quiz) return missing();
        if (!topic) return page(labelFor(quiz, lang), lang, sourcePackView(track, data, pack, lang), track, selected);
        const item = sourceItem(pack, topic);
        return item ? page(t('practice.sourceItem', lang, { n: item.item }), lang, sourceItemView(track, data, pack, item, lang), track, selected) : missing();
      }
      case 'curricula': return (id && !data.subjects.has(id)) || (topic && data.topics.get(topic)?.subject_id !== id)
        ? missing() : page(id ? subjectName(data, id, lang) : title('curricula'), lang, curriculaView(data, track, lang, id, topic, subjectTopics), track, selected);
      case 'resources': {
        const tabs = [['', 'officialResources'], ['az', 'azResources'], ['students', 'statistics'], ['teachers', 'teacherStats']];
        const active = id || '';
        if (!tabs.some(([key]) => key === active)) return missing();
        const nav = `<nav class="resource-nav" aria-label="${tx('resources', lang)}">${tabs.map(([key, label]) =>
          `<a href="${pathFor(track.id, 'resources')}${key ? `/${key}` : ''}"${key === active ? ' aria-current="page"' : ''}>${tx(label, lang)}</a>`).join('')}</nav>`;
        const content = active === 'az' ? azerbaijaniResources(data, lang) : active === 'teachers' ? teacherStatistics(data, lang)
          : resourcesView(data, lang, languageName, active === 'students');
        const view = typeof content === 'string' ? { html: content } : content;
        return page(title('resources'), lang, { ...view, html: nav + view.html }, track, selected);
      }
      case 'teachers': return page(title('teachers'), lang, teacherCatalog(track, data, lang), track, selected);
      case 'teacher-sheet': {
        const record = data.teacherExams.find((exam) => exam.id === id);
        if (!record) return missing();
        const { title: examTitle, view } = teacherSheet(record, track, data, lang);
        return page(examTitle, lang, view, track, 'teachers');
      }
      case 'teacher-quiz': {
        const record = data.teacherExams.find((exam) => exam.id === id);
        if (!record?.answers?.length) return missing();
        const item = teacherQuiz(record, track, data, lang);
        return page(item.title, lang, { ...item.view, html: savedButton(pathFor(track.id, selected, id), item.title, lang) + item.view.html }, track, 'teachers');
      }
      case 'quiz': {
        const quiz = data.quizzes.get(id) ?? data.pdfQuizzes.get(id);
        if (!quiz) return missing();
        const exam = quiz.exam_id ? data.exams.get(quiz.exam_id) : null;
        const view = quizView(quiz, track, data, lang);
        const sources = sourcePackLink(track, data, quiz, lang);
        return page(exam ? examTitle(exam, data, lang) : labelFor(quiz, lang), lang, {
          ...view, html: examMeta(exam, lang) + savedButton(pathFor(track.id, selected, id), exam ? examTitle(exam, data, lang) : labelFor(quiz, lang), lang)
            + (sources ? `<p>${sources}</p>` : '') + view.html,
        }, track, 'quizzes');
      }
      case 'exam': {
        const exam = data.exams.get(id);
        if (!exam) return missing();
        const quiz = [...data.pdfQuizzes.values()].find((row) => row.exam_id === exam.id);
        const scoreLink = quiz ? `<a class="btn" href="${pathFor(track.id, 'quiz', quiz.id)}">${tx('startExam', lang)}</a>` : '';
        const sheetLink = `<a class="btn${quiz ? ' btn-quiet' : ''}" href="${pathFor(track.id, 'sheet', exam.id)}">${tx('openSheet', lang)}</a>`;
        const sameBooklet = exam.paper_asset_id === 'naec-2026-asset-102';
        const timedLink = sameBooklet ? `<p><a href="${pathFor(track.id, 'simulation', 'general-skills')}">${esc(t('sim.generalTrack', lang))}</a></p>` : '';
        return page(examTitle(exam, data, lang), lang, {
          html: `${examMeta(exam, lang)}<div class="practice-exam-intro">${scoreLink}${sheetLink}</div>${timedLink}
            <div class="practice-workspace">${paperPanel(paperDocuments(exam, data), lang)}
              <section class="card"><h2>${tx('officialDocuments', lang)}</h2>
                <p>${tx(quiz ? 'pdfInstructions' : 'manualMarking', lang)}</p>
                ${examAssetLinks(exam, data, lang)}</section></div>`,
          mount: (root) => mountPaper(root, lang),
        }, track, 'exams');
      }
      case 'sheet': {
        const exam = data.exams.get(id);
        if(!exam)return missing();
        // Reuse the published exact question formats for personal practice,
        // without creating a timed/verified simulation or touching its storage.
        const subjects=await getSubjects().catch(()=>[]);
        const practiceBlueprint=subjects.map(subject=>timedExamFor(data,subject,exam.exam_language))
          .find(entry=>entry?.exam.id===exam.id);
        return page(examTitle(exam,data,lang),lang,sheetView(exam,track,data,lang,undefined,practiceBlueprint),track,'exams');
      }
      case 'simulation-exam': {
        const exam = data.exams.get(id);
        if (!exam) return missing();
        const subjects = await getSubjects();
        const timed = subjects.map((subject) => timedExamFor(data, subject, exam.exam_language))
          .find((entry) => entry?.exam.id === exam.id);
        if (!timed) return missing();
        const view = sheetView(exam, track, data, lang, timed);
        const back = `<p data-timed-back><a href="${pathFor(track.id, 'simulation')}">${esc(t('sim.admission', lang))}</a></p>`;
        return page(examTitle(exam, data, lang), lang, { ...view, html: back + view.html });
      }
      default: return missing();
    }
  } catch (error) {
    console.error('Could not render practice catalog', error);
    return page(title('catalog'), lang, `<p class="notice notice--error" role="alert">${esc(t('error.load', lang))}</p>`, track);
  }
}
