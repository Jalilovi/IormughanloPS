export const base = '/IormughanloPS/';
export const asset = path => typeof window === 'undefined' ? path : base + path;
export function routeFrom(url) {
  if (url.searchParams.has('code') || url.searchParams.has('error_code')) return 'account';
  const section = url.pathname.slice(base.length).split('/')[0];
  const id = url.searchParams.get('id') || '';
  const safeId = /^[\w-]{1,140}$/.test(id);
  if(!url.hash.startsWith('#/') && section==='test' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id))return 'assignment/'+id;
  const direct = section === 'test'
    ? 'practice/naec/' + (safeId ? (id.startsWith('teacher-') ? 'teacher-quiz/' : 'quiz/')+id : 'quizzes')
    : section;
  const route = url.hash.startsWith('#/') ? url.hash.slice(2) : direct;
  return /^(?:(?:programs|practice)(?:\/[\w.%~-]{1,200}){0,6}|home|subjects|account|admin|privacy)$/.test(route) ? route : 'home';
}
export const currentRoute = () => routeFrom(new URL(location.href));
