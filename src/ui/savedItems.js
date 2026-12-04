import { accountState } from '../services/accountService.js';
import { read, studyKeys, write } from '../services/storageService.js';
import { t } from '../i18n/i18n.js';
import { esc } from './dom.js';

const prefix = 'practice:saved:';
const isSavedRoute = (href) => typeof href === 'string' && /^#\/(?:programs\/[\w-]+(?:\/[\w-]+)?|practice\/[\w-]+\/(?:quiz|teacher-quiz)\/[\w-]+)$/.test(href);
const caption = (saved, lang) => t(saved ? 'profile.unsave' : 'profile.saveItem', lang);

export function savedButton(href, title, lang, iconOnly = false) {
  if (!accountState().user || !isSavedRoute(href)) return '';
  const saved = Boolean(read(prefix + href));
  return `<button class="saved-button${iconOnly ? ' saved-icon-only' : ''}" type="button" data-save-item="${esc(href)}" data-save-title="${esc(title)}" aria-pressed="${saved}" aria-label="${esc(caption(saved, lang))}"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M6 5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v15l-6-4-6 4Z"/></svg><span>${esc(caption(saved, lang))}</span></button>`;
}

export function savedItems() {
  return studyKeys(prefix).map((key) => [key.slice(prefix.length), read(key)])
    .filter(([href, title]) => isSavedRoute(href) && typeof title === 'string' && title);
}

export function mountSavedButtons(root, currentLang) {
  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-save-item]');
    if (!button || !accountState().user) return;
    const href = button.dataset.saveItem;
    if (!isSavedRoute(href)) return;
    const saved = !read(prefix + href);
    write(prefix + href, saved ? button.dataset.saveTitle : false);
    button.setAttribute('aria-pressed', String(saved));
    button.setAttribute('aria-label', caption(saved, currentLang()));
    button.querySelector('span').textContent = caption(saved, currentLang());
    const row = button.closest('[data-saved-row]');
    if (row && !saved) {
      const destination = (row.nextElementSibling || row.previousElementSibling)?.querySelector('button');
      root.querySelector('#profile-saved-empty').hidden = Boolean(destination);
      const fallback = root.querySelector('#profile-saved-title');
      row.remove();
      (destination || fallback)?.focus();
    }
  });
}
