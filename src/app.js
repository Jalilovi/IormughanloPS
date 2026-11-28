import { getState, setState, subscribe } from './state/appState.js';
import { MENU_LANGS, DEFAULT_LANG, loadLocale, t } from './i18n/i18n.js';
import { read, write } from './services/storageService.js';
import { currentRoute, initRouter } from './router.js';
import { renderHome } from './ui/renderHome.js';
import { renderPrograms, mountPrograms } from './ui/renderPrograms.js';
import { renderSubjects } from './ui/renderSubjects.js';

const views = { home: renderHome, programs: renderPrograms, subjects: renderSubjects };
const mounts = { programs: mountPrograms }; // optional: wires events after the HTML is on the page

const main = document.getElementById('main');
const langSelect = document.getElementById('lang-select');
const siteNav = document.getElementById('site-nav');
const navToggle = document.querySelector('.nav-toggle');

let renderId = 0;
let lastRoute = null;

function detectLang() {
  const saved = read('lang', null);
  if (MENU_LANGS.includes(saved)) return saved;
  const browser = (navigator.language || '').slice(0, 2).toLowerCase();
  return MENU_LANGS.includes(browser) ? browser : DEFAULT_LANG;
}

// Header, footer, <html lang>, page title.
function applyChrome({ lang, route }) {
  document.documentElement.lang = lang;
  langSelect.value = lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n, lang);
  });
  document.querySelectorAll('[data-route]').forEach((a) => {
    if (a.dataset.route === route) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  document.title = `${t(`nav.${route}`, lang)} | Iormughanlo Public School`;
}

async function render() {
  const id = ++renderId; // ignore outdated renders if the user clicks fast
  const state = getState();
  await loadLocale(state.lang);
  const html = await views[state.route](state.lang);
  if (id !== renderId) return;

  main.innerHTML = html;
  mounts[state.route]?.(main, state.lang);
  applyChrome(state);

  if (lastRoute !== null && lastRoute !== state.route) {
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
    siteNav.classList.remove('is-open');
    navToggle.setAttribute('aria-expanded', 'false');
  }
  lastRoute = state.route;
}

function init() {
  setState({ lang: detectLang(), route: currentRoute() });
  subscribe(render);
  initRouter((route) => setState({ route }));

  langSelect.addEventListener('change', () => {
    const lang = langSelect.value;
    if (!MENU_LANGS.includes(lang)) return;
    write('lang', lang);
    setState({ lang });
  });

  navToggle.addEventListener('click', () => {
    const open = siteNav.classList.toggle('is-open');
    navToggle.setAttribute('aria-expanded', String(open));
  });

  render();
}

init();
