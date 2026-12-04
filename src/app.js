import { getState, setState, subscribe } from './state/appState.js';
import { MENU_LANGS, DEFAULT_LANG, loadLocale, t } from './i18n/i18n.js';
import { read, write } from './services/storageService.js';
import { currentRoute, initRouter } from './router.js';
import { renderHome } from './ui/renderHome.js';
import { renderPrograms, mountPrograms } from './ui/renderPrograms.js';
import { renderSubjects } from './ui/renderSubjects.js';
import { renderPractice } from './ui/renderPractice.js';
import { mountAccount, renderAccount } from './ui/renderAccount.js';
import { accountEnabled, accountState, initAccounts, onAccountChange } from './services/accountService.js';
import { mountSavedButtons } from './ui/savedItems.js';

const views = { home: renderHome, programs: renderPrograms, subjects: renderSubjects, practice: renderPractice, account: renderAccount };
const mounts = { programs: mountPrograms, account: mountAccount };

const main = document.getElementById('main');
const langSelect = document.getElementById('lang-select');
const siteNav = document.getElementById('site-nav');
const navToggle = document.querySelector('.nav-toggle');
const skipLink = document.querySelector('.skip-link');
const footerLangs = document.querySelectorAll('.footer-langs button');

let renderId = 0;
let lastRoute = null;
let lastLang = null;
let unmountView;
let viewAnimation;

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function detectLang() {
  const saved = read('lang', null);
  if (MENU_LANGS.includes(saved)) return saved;
  const browser = (navigator.language || '').slice(0, 2).toLowerCase();
  return MENU_LANGS.includes(browser) ? browser : DEFAULT_LANG;
}

function changeLang(lang) {
  if (!MENU_LANGS.includes(lang)) return;
  if (!accountState().user) write('lang', lang);
  setState({ lang });
}

function setNavOpen(open) {
  siteNav.classList.toggle('is-open', open);
  navToggle.setAttribute('aria-expanded', String(open));
}

// Header, footer, <html lang>, page title.
function applyChrome({ lang, route }) {
  document.documentElement.lang = lang;
  langSelect.value = lang;
  document.querySelector('[data-active-language]').textContent = lang.toUpperCase();
  document.querySelector('[data-account-label]').textContent = t(accountState().user ? 'nav.account' : 'account.signIn', lang);
  navToggle.setAttribute('aria-label', t('nav.menu', lang));
  siteNav.setAttribute('aria-label', t('nav.menu', lang));
  document.querySelector('.footer-langs').setAttribute('aria-label', t('lang.label', lang));
  footerLangs.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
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
  const { lang, route } = getState();
  const [page, ...segments] = route.split('/');
  await loadLocale(lang);
  if (id !== renderId) return;
  // The home content is static for a language. Auth only changes its header.
  if (page === 'home' && lastRoute === route && lastLang === lang) {
    main.inert = false;
    applyChrome({ lang, route: page });
    return;
  }
  const view = await views[page](lang, segments);
  if (id !== renderId) return;

  unmountView?.();
  main.innerHTML = typeof view === 'string' ? view : view.html;
  main.inert = false;
  const cleanup = typeof view === 'string' ? mounts[page]?.(main, lang) : view.mount?.(main);
  unmountView = typeof cleanup === 'function' ? cleanup : undefined;
  applyChrome({ lang, route: page });

  if (lastRoute !== null && lastRoute !== route) {
    viewAnimation?.cancel();
    if (!reducedMotion.matches) {
      viewAnimation = main.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: 'ease-out' });
    }
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
    setNavOpen(false);
  }
  lastRoute = route;
  lastLang = lang;
}

function init() {
  const authorization = new URLSearchParams(location.search);
  if (accountEnabled && (authorization.has('code') || authorization.has('error_code'))) {
    history.replaceState(null, '', '#/account');
  }
  setState({ lang: detectLang(), route: currentRoute() });
  subscribe(render);
  mountSavedButtons(main, () => getState().lang);
  let previousAccount = accountState();
  let previousPreference;
  onAccountChange(() => {
    const next = accountState();
    const changedUser = previousAccount.user?.id !== next.user?.id;
    const restored = previousAccount.state === 'syncing';
    const preference = next.user?.user_metadata?.ips_profile?.language;
    const preferenceChanged = preference !== previousPreference;
    if (changedUser) {
      unmountView?.();
      unmountView = undefined;
      main.inert = true;
    }
    previousAccount = next;
    previousPreference = preference;
    if ((changedUser || preferenceChanged) && MENU_LANGS.includes(preference) && preference !== getState().lang) changeLang(preference);
    else if (changedUser && !next.user && detectLang() !== getState().lang) changeLang(detectLang());
    else if (currentRoute() === 'account' || changedUser || restored) render();
  });
  initAccounts();
  initRouter((route) => setState({ route }));

  langSelect.addEventListener('change', () => changeLang(langSelect.value));
  footerLangs.forEach((b) => b.addEventListener('click', () => changeLang(b.dataset.lang)));
  skipLink.addEventListener('click', (event) => {
    event.preventDefault();
    main.focus();
  });
  navToggle.addEventListener('click', (event) => {
    const open = navToggle.getAttribute('aria-expanded') === 'false';
    setNavOpen(open);
    if (open && event.detail === 0) siteNav.querySelector('a').focus();
  });
  siteNav.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-route]');
    if (!link || navToggle.getAttribute('aria-expanded') === 'false') return;
    setNavOpen(false);
    if (link.dataset.route === currentRoute()) main.focus({ preventScroll: true });
  });
  siteNav.closest('.site-header').addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || navToggle.getAttribute('aria-expanded') === 'false') return;
    setNavOpen(false);
    navToggle.focus();
  });

  render();
}

init();
