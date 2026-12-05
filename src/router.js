// Hash routing keeps links working on static hosts.
const ROUTES = ['home', 'programs', 'subjects', 'practice', 'account', 'admin', 'privacy'];

export function currentRoute() {
  const name = location.hash.replace(/^#\/?/, '') || 'home';
  if (name.startsWith('practice/') || name.startsWith('programs/')) return name;
  return ROUTES.includes(name) ? name : 'home';
}

export function initRouter(onChange) {
  window.addEventListener('hashchange', () => onChange(currentRoute()));
}
