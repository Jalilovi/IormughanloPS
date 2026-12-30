// The splash is decorative. Any uncertain route, storage or visibility state skips it.
export function eligibleSignature(raw) {
  const url = new URL(raw);
  return (url.pathname === '/IormughanloPS/' || url.pathname === '/IormughanloPS')
    && !url.search && ['', '#/', '#/home'].includes(url.hash);
}

export function startSignature(eligible) {
  try {
    if (!eligible(location.href) || document.visibilityState !== 'visible') return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    if (motion.matches || sessionStorage.getItem('ips-signature-v1')) return;
    sessionStorage.setItem('ips-signature-v1', '1');
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };
    const root = document.documentElement;
    let timer;
    let fadeTimer;
    let homeReady = false;
    let scriptFailed = false;
    let strokes = 0;
    let fading = false;
    const dismiss = () => {
      root.removeAttribute('data-ips-signature');
      root.removeAttribute('data-ips-signature-fade');
      root.removeAttribute('data-ips-signature-slow');
      clearTimeout(timer);
      clearTimeout(fadeTimer);
      controller.abort();
    };
    // The mark is decorative and must never intercept input, auth or navigation.
    // An interrupted boot still falls back to the accessible startup screen.
    for (const event of ['pointerdown', 'keydown', 'focusin']) {
      document.addEventListener(event, dismiss, options);
    }
    document.addEventListener('visibilitychange', dismiss, options);
    window.addEventListener('hashchange', dismiss, options);
    window.addEventListener('pagehide', dismiss, options);
    motion.addEventListener('change', dismiss, options);
    window.addEventListener('error', event => {
      if (event.target instanceof HTMLScriptElement) scriptFailed = true;
    }, options);
    const reveal = () => {
      if (!homeReady || strokes < 2 || fading) return;
      fading = true;
      root.setAttribute('data-ips-signature-fade', '');
      // Safety only: a normal exit is driven by the fade animation end.
      fadeTimer = setTimeout(dismiss, 500);
    };
    document.addEventListener('ips:home-ready', () => {
      homeReady = true;
      reveal();
    }, options);
    document.addEventListener('animationend', event => {
      if (event.animationName === 'ips-signature-write') {
        strokes += 1;
        reveal();
      } else if (event.animationName === 'ips-signature-fade') {
        dismiss();
      }
    }, options);
    // Slow transfers can outlast the animation. Show the existing live status
    // over the mark while waiting for localized home, with a hard retry bound.
    timer = setTimeout(() => {
      if (homeReady || scriptFailed || !document.querySelector('.ips-startup-loading')) return dismiss();
      root.setAttribute('data-ips-signature-slow', '');
      timer = setTimeout(dismiss, 8500);
    }, 6500);
    document.documentElement.setAttribute('data-ips-signature', '');
  } catch {
    document.documentElement.removeAttribute('data-ips-signature');
    document.documentElement.removeAttribute('data-ips-signature-fade');
  }
}

export const signatureBootstrapScript = '('+startSignature.toString()+')('+eligibleSignature.toString()+');';
