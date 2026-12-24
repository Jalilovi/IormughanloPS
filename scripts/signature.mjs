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
    let timer;
    let started = false;
    const dismiss = () => {
      document.documentElement.removeAttribute('data-ips-signature');
      clearTimeout(timer);
      controller.abort();
    };
    // Never intercept navigation, focus, input, or auth. A slow or stalled page
    // cannot be held behind the signature; the CSS also hides it independently.
    for (const event of ['pointerdown', 'keydown', 'focusin']) {
      document.addEventListener(event, dismiss, options);
    }
    document.addEventListener('visibilitychange', dismiss, options);
    window.addEventListener('hashchange', dismiss, options);
    window.addEventListener('pagehide', dismiss, options);
    motion.addEventListener('change', dismiss, options);
    // CSS may arrive after the head script. Bound the full visual sequence
    // from the first actual animation frame, not from the network response.
    document.addEventListener('animationstart', event => {
      if (started || event.animationName !== 'ips-signature-write') return;
      started = true;
      clearTimeout(timer);
      timer = setTimeout(dismiss, 1100);
    }, options);
    document.addEventListener('animationend', event => {
      if (event.animationName === 'ips-signature-fade') dismiss();
    }, options);
    timer = setTimeout(dismiss, 2000);
    document.documentElement.setAttribute('data-ips-signature', '');
  } catch {
    document.documentElement.removeAttribute('data-ips-signature');
  }
}

export const signatureBootstrapScript = '('+startSignature.toString()+')('+eligibleSignature.toString()+');';
