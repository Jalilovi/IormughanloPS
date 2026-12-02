// Hash routing keeps links working on static hosts.
const ROUTES = ['home', 'programs', 'subjects', 'practice'];

export function currentRoute() {
  const name = location.hash.replace(/^#\/?/, '') || 'home';
  if (name.startsWith('practice/')) return name;
  return ROUTES.includes(name) ? name : 'home';
}

export function initRouter(onChange) {
  window.addEventListener('hashchange', () => onChange(currentRoute()));
}
