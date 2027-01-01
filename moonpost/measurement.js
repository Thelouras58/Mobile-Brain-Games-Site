(() => {
  'use strict';
  const debug = ['localhost', '127.0.0.1'].includes(location.hostname);
  const origin = location.origin;
  const route = '/moonpost/';
  const receiver = route + 'statistics.html';
  const allowed = id => id === 'G-2D64YBHD7D' || (debug && id === 'G-TEST000000');
  if (!debug && origin !== 'https://mobilebraingames.com') return;
  const catalog = () => (self === parent ? self : parent).moonpostLevelCount;
  const valid = (name, level) => Number.isInteger(level) && level >= 1 && Number.isInteger(catalog()) && level <= catalog() &&
    ['game_start', 'level_start', 'level_complete', 'tutorial_complete', 'level_retry'].includes(name);

  if (location.pathname === receiver) {
    if (self === parent || parent !== top) return;
    addEventListener('message', e => {
      if (e.origin !== origin || e.source !== parent || !e.ports[0] ||
          parent.location.pathname !== route || !allowed(e.data?.id) ||
          !/^mp[a-f0-9]{16}$/.test(e.data.prefix)) return;
      const {id, prefix} = e.data;
      const url = 'https://mobilebraingames.com/moonpost/';
      const layer = window.dataLayer = [];
      function tag() { layer.push(arguments); }
      tag('consent', 'default', {analytics_storage:'granted', ad_storage:'denied',
        ad_user_data:'denied', ad_personalization:'denied'});
      const config = {send_page_view:false, allow_google_signals:false,
        allow_ad_personalization_signals:false, page_location:url, page_referrer:'',
        page_title:'Moonpost: Lantern Wake', cookie_prefix:prefix, cookie_path:route,
        cookie_domain:'none', cookie_expires:0, ...(debug ? {debug_mode:true} : {})};
      tag('set', config);
      tag('js', new Date());
      tag('config', id, config);
      e.ports[0].onmessage = ({data:[name, level]}) => {
        if (valid(name, level)) tag('event', name, {send_to:id, level, level_name:'stop_'+level,
          page_location:url, page_referrer:'', ...(debug ? {debug_mode:true} : {})});
      };
      const script = document.createElement('script');
      script.async = true;
      script.referrerPolicy = 'no-referrer';
      script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
      document.head.append(script);
    }, {once:true});
    return;
  }

  const id = document.querySelector('meta[name=moonpost-stream]')?.content;
  window.moonpostEnabled = self === top && location.pathname === route && allowed(id);
  if (!window.moonpostEnabled) return;
  let frame, port, prefix, first = true;
  function dispose() {
    port?.close();
    port = undefined;
    frame?.remove();
    frame = undefined;
    first = true;
    if (!prefix) return;
    const old = prefix;
    prefix = undefined;
    for (const cookie of document.cookie.split(';')) {
      const key = cookie.trim().split('=')[0];
      if (key.startsWith(old + '_')) for (const path of [route, '/moonpost', '/']) {
        document.cookie = key + '=; Max-Age=0; Path=' + path + '; SameSite=Lax';
      }
    }
  }
  window.moonpostConsent = grant => {
    if (!grant) { dispose(); return; }
    if (frame) return;
    const current = frame = document.createElement('iframe');
    prefix = 'mp' + Array.from(crypto.getRandomValues(new Uint8Array(8)),
      n => n.toString(16).padStart(2, '0')).join('');
    current.referrerPolicy = 'no-referrer';
    current.hidden = true;
    current.title = 'Moonpost statistics';
    const channel = new MessageChannel();
    port = channel.port1;
    current.onload = () => {
      if (current === frame) current.contentWindow.postMessage({id, prefix}, origin, [channel.port2]);
    };
    current.src = receiver;
    document.body.append(current);
  };
  window.moonpostEvent = (name, level) => {
    if (!port || name === 'game_start' || !valid(name, level)) return;
    if (first && name === 'level_start') {
      first = false;
      port.postMessage(['game_start', level]);
    }
    port.postMessage([name, level]);
  };
  addEventListener('pagehide', dispose);
  addEventListener('pageshow', e => { if (e.persisted) window.moonpostReset?.(); });
})();
