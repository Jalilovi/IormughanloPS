// Hash routing: #/ (home), #/programs, #/subjects. Works on any static host.
const ROUTES = ['home', 'programs', 'subjects'];

export function currentRoute() {
  const name = location.hash.replace(/^#\/?/, '') || 'home';
  return ROUTES.includes(name) ? name : 'home';
}

export function initRouter(onChange) {
  window.addEventListener('hashchange', () => onChange(currentRoute()));
}
