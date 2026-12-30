// Local to the three named policy pages. No tag request or storage on arrival.
(() => {
  const area = document.querySelector('[data-policy-choice]');
  if (!area) return;
  const id = 'G-JT3YJPBX97';
  const allow = area.querySelector('[data-allow]');
  const deny = area.querySelector('[data-deny]');
  const state = area.querySelector('[role=status]');
  const path = location.pathname;
  const off = 'Off · Ανενεργά';
  let active = false;
  function stop() {
    state.textContent = off;
    const wasActive = active;
    active = false;
    if (wasActive) window['ga-disable-' + id] = true;
    // A visit can end before its session cookies expire. A later decline
    // should clear this path's analytics cookies even if the tag is absent.
    try {
      for (const item of document.cookie.split(';')) {
        const key = item.split('=')[0].trim();
        if (/^mbgpolicy_ga(?:_[A-Za-z0-9]+)?$/.test(key)) {
          document.cookie = key + '=; Max-Age=0; Path=' + path + '; SameSite=Lax; Secure';
        }
      }
    } catch {
      // Storage can be blocked after opt-in. Still unload the tag below.
    }
    if (!wasActive) return;
    // Fully unload the vendor library on withdrawal.
    location.reload();
  }
  window.addEventListener('pageshow', event => {
    if (event.persisted && active) stop();
  });
  deny.addEventListener('click', stop);
  allow.addEventListener('click', () => {
    if (active) return;
    try {
      void document.cookie;
    } catch {
      state.textContent = 'Unavailable · Μη διαθέσιμα';
      return;
    }
    active = true;
    allow.disabled = true;
    state.textContent = 'Allowed for this visit · Επιτρέπονται για αυτή την επίσκεψη';
    const layer = window.dataLayer = [];
    function tag() { layer.push(arguments); }
    tag('consent', 'default', {
      analytics_storage: 'granted', ad_storage: 'denied',
      ad_user_data: 'denied', ad_personalization: 'denied'
    });
    tag('js', new Date());
    tag('config', id, {
      page_location: location.origin + path, page_referrer: '',
      allow_google_signals: false, allow_ad_personalization_signals: false,
      cookie_prefix: 'mbgpolicy', cookie_path: path,
      cookie_domain: 'none', cookie_expires: 0, cookie_flags: 'SameSite=Lax;Secure'
    });
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    script.onerror = () => {
      state.textContent = 'Unavailable · Μη διαθέσιμα';
    };
    document.head.appendChild(script);
  });
})();
