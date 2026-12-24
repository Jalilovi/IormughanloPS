// Native browser viewer fallback: exact public HTTPS hosts and PDF paths only.
// Validate the raw address before URL normalization (including encoded traversal).
export function officialNativePaperUrl(raw, focus = false) {
  if (focus || typeof raw !== 'string' || /[\\\u0000-\u001f\u007f]|%(?:2e|2f|5c|00|25)|\/(?:\.{1,2})(?:\/|$)/i.test(raw)) return null;
  let url;
  try { url = new URL(raw); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      !['naec.ge', 'www.naec.ge'].includes(url.hostname) ||
      !/^\/uploads\/postData\/.+\.pdf$/i.test(url.pathname) ||
      url.search || (url.hash && !/^#page=[1-9]\d{0,5}$/.test(url.hash))) return null;
  return url.href;
}
