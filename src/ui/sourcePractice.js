import { t } from '../i18n/i18n.js';
import { read, write } from '../services/storageService.js';
import { esc } from './dom.js';
import { mountPaper, paperPanel } from './paperReader.js';
import { actions, externalLink, filteredList, labelFor, languageName, optionField, pathFor, tx } from './practiceDom.js';

const itemId = (item) => `${item.group}~${item.item}`;
const href = (track, ...parts) => pathFor(track.id, 'source-questions', ...parts);
const providerNames = { naec: 'NAEC', openstax: 'OpenStax', illustrative: 'Illustrative Mathematics' };

function sourceUrl(reference, data) {
  if (!reference) return '';
  const [document, anchor] = reference;
  const url = data.sourceDocuments[document];
  return url && (anchor ? `${url}#${anchor}` : url);
}

function providerLabel(item, data, lang) {
  const exam = data.exams.get(item.group);
  return [providerNames[item.provider], languageName(item.language, lang), exam?.year,
    exam?.variant && `${t('practice.variant', lang)} ${exam.variant}`].filter(Boolean).join(' · ');
}

function storageKey(track, pack, item) {
  return `practice:${track.id}:source-question:${pack.id}:${itemId(item)}`;
}

export function sourcePackLink(track, data, quiz, lang) {
  const pack = data.sourcePacks.get(quiz.id);
  return pack?.items.length ? `<a href="${href(track, pack.id)}" data-source-pack>${tx('sourceQuestionCount', lang, { n: pack.items.length })}</a>` : '';
}

export function sourceCatalogue(track, data, lang) {
  const packs = [...data.sourcePacks.values()].filter((pack) => data.quizzes.has(pack.id));
  const total = packs.reduce((sum, pack) => sum + pack.items.length, 0);
  return `<p>${tx('sourceQuestionIntro', lang, { n: total })}</p>
    <ul class="practice-list">${packs.map((pack) => `<li class="card">
      <h2><a href="${href(track, pack.id)}">${esc(labelFor(data.quizzes.get(pack.id), lang))}</a></h2>
      <p class="meta">${tx('questionsCount', lang, { n: pack.items.length })}</p></li>`).join('')}</ul>`;
}

export function sourcePackView(track, data, pack, lang) {
  const listing = filteredList({
    controls: optionField('provider', [...new Set(pack.items.map((item) => item.provider))]
      .map((id) => [id, providerNames[id]]), lang, 'sourceProvider'),
    lang,
    items: pack.items,
    matches: (item, filters) => !filters.provider || filters.provider === item.provider,
    render(item) {
      const completed = read(storageKey(track, pack, item))?.completed;
      return `<li class="card">
        <h2><a href="${href(track, pack.id, itemId(item))}">${tx('sourceItem', lang, { n: item.item })}</a></h2>
        <p class="meta">${esc(providerLabel(item, data, lang))}${completed ? ` · ${tx('sourceDone', lang)}` : ''}</p></li>`;
    },
  });
  return { ...listing, html: `<p><a href="${pathFor(track.id, 'quiz', pack.id)}">${tx('sourceBackToQuiz', lang)}</a></p>
    <p>${tx('sourcePackIntro', lang)}</p>${listing.html}` };
}

export function sourceItemView(track, data, pack, item, lang) {
  const question = sourceUrl(item.question, data);
  const solution = sourceUrl(item.solution, data);
  const official = item.provider === 'naec';
  const key = storageKey(track, pack, item);
  const saved = read(key, {});
  const selected = item.choices?.includes(saved?.answer) ? saved.answer : '';
  const completed = Boolean(saved?.completed && (!item.choices || selected));
  const active = pack.items.indexOf(item);
  const previous = pack.items[active - 1];
  const next = pack.items[active + 1];
  const statusText = (answer, done) => done ? tx(item.choices ?
    (answer === item.answer ? 'sourceCorrect' : 'sourceIncorrect') : 'sourceDone', lang) : '';
  const officialLinks = actions([
    externalLink(sourceUrl(item.context, data), t('practice.sourceContext', lang)),
    externalLink(sourceUrl(item.audio, data), t('practice.audio', lang)),
  ]);
  const answer = `<section class="card" data-source-answer>
    <h2>${tx('yourAnswer', lang)}</h2>
    ${official ? officialLinks : `<p>${externalLink(question, t('practice.sourceOpenQuestion', lang))}</p>`}
    ${item.choices ? `<form>
      <label class="field"><span>${tx('sourceChoose', lang)}</span><select data-source-choice>
      <option value="">${tx('noAnswer', lang)}</option>${[...item.choices].map((choice) => `<option${choice === selected ? ' selected' : ''}>${esc(choice)}</option>`).join('')}</select></label>
      <button class="btn" type="submit"${selected ? '' : ' disabled'}>${tx('sourceCheck', lang)}</button>
    </form>` : `<label class="practice-option"><input type="checkbox" data-source-done${completed ? ' checked' : ''}> ${tx('sourceMarkDone', lang)}</label>`}
    <p role="status" data-source-status>${statusText(selected, completed)}</p>
    <p class="notice notice--error" data-source-error role="status" hidden>${tx('storageUnavailable', lang)}</p>
    ${externalLink(solution, t(official ? 'practice.scoringKey' : 'practice.sourceSolution', lang))}</section>`;
  const html = `<p class="meta">${esc(providerLabel(item, data, lang))} · ${tx('sourcePosition', lang, { current: active + 1, total: pack.items.length })}</p>
    <div class="tile-actions">
      ${previous ? `<a class="btn btn-quiet" href="${href(track, pack.id, itemId(previous))}">${tx('sourcePrevious', lang)}</a>` : ''}
      <a class="btn btn-quiet" href="${href(track, pack.id)}">${tx('sourceBackToPack', lang)}</a>
      ${next ? `<a class="btn btn-quiet" href="${href(track, pack.id, itemId(next))}">${tx('sourceNext', lang)}</a>` : ''}
    </div>
    ${official ? `<div class="practice-workspace">${paperPanel([{ key: 'examPaper', asset: { url: question } }], lang)}${answer}</div>` : answer}`;
  return { html, mount(root) {
    const panel = root.querySelector('[data-source-answer]');
    const status = panel.querySelector('[data-source-status]');
    const error = panel.querySelector('[data-source-error]');
    const choice = panel.querySelector('[data-source-choice]');
    const checkbox = panel.querySelector('[data-source-done]');
    const submit = panel.querySelector('button[type="submit"]');
    function save(answer, done) {
      error.hidden = write(key, { answer, completed: done });
      status.innerHTML = statusText(answer, done);
    }
    choice?.addEventListener('change', () => {
      save(choice.value, false);
      submit.disabled = !choice.value;
    });
    submit?.form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (choice.value && item.choices.includes(choice.value)) save(choice.value, true);
    });
    checkbox?.addEventListener('change', () => save('', checkbox.checked));
    return mountPaper(root, lang);
  } };
}

export function sourceItem(pack, id) {
  return pack.items.find((item) => itemId(item) === id);
}
