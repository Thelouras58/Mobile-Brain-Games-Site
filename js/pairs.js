// Web rules from Simple-Flutter-Memory-Game 1432af3 (1.2.1+33).
(() => {
  const board = document.getElementById('pairs');
  const ui = JSON.parse(board.dataset.labels);
  const get = id => board.querySelector('#' + id);
  const pictures = [
    ["🐔","🦖","🐄","🐠","🐘","🦋","🐶","🐱","🐵","🦁","🦒","🐙"],
    ["🍎","🍕","🍣","🍔","🍦","🍩","🍗","🍺","🍷","🍵","🌮","🥐"],
    ["🇺🇸","🇬🇧","🇫🇷","🇩🇪","🇮🇹","🇯🇵","🇦🇺","🇧🇷","🇨🇦","🇨🇳","🇲🇽","🇰🇷"],
    ["✈️","🚗","🚢","🚂","🚲","🏝️","🗽","🗼","🏰","🌋","🏟️","🏜️"],
    ["🔨","🪛","🔧","🪚","🔌","💡","🔬","🔭","📡","⚖️","🧯","🧱"],
    ["⚽","🏀","🎾","🏈","⚾","🏐","🏓","🏸","🥊","🏊","⛸️","🛹"],
    ["🚀","🛸","🌕","⭐","🪐","☄️","🌌","🔭","👨‍🚀","🛰️","🌠","🌍"],
    ["🌿","🌸","🍄","🌊","🏔️","🌵","🌴","🍁","🌺","🦋","🐚","🌾"],
    ["⛈️","🌈","❄️","☀️","🌪️","🌊","⚡","🌙","🌧️","🌤️","🌫️","🌡️"],
    ["🎃","🎄","🎆","🎂","🎁","🥂","🐣","🎭","🎪","🎠","🎑","🧨"],
  ];
  const seconds = [45, 45, 55, 65];
  // [required level, wins] for each theme.
  const gates = [[0,0],[0,1],[0,3],[1,1],[1,3],[1,5],[2,1],[2,3],[2,5],[3,3]];
  const storageKey = 'mbg.pairs.v1';
  const defaults = {wins:[0,0,0,0], best:0, history:[], dark:false, sound:true, vibrate:true};
  const valid = n => Number.isSafeInteger(n) && n >= 0;
  const recordOK = r => r && Number.isFinite(Date.parse(r.date)) &&
    valid(r.difficulty) && r.difficulty < 4 && valid(r.moves) && valid(r.score) && typeof r.isWin === 'boolean';
  let writable = true;

  function read() {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved !== null) {
        const data = JSON.parse(saved);
        if (!Array.isArray(data.wins) || data.wins.length !== 4 || !data.wins.every(valid) ||
            !valid(data.best) || !Array.isArray(data.history) || !data.history.every(recordOK)) throw Error();
        return data;
      }
      // Import once, never write to or delete any Flutter keys.
      const old = key => {
        try { return JSON.parse(localStorage.getItem('flutter.' + key)); }
        catch { return null; }
      };
      const data = {...defaults};
      let wins;
      try { wins = JSON.parse(old('winCounts')); } catch { wins = {}; }
      data.wins = ['easy','medium','hard','extreme'].map(k => valid(wins?.[k]) ? wins[k] : 0);
      data.best = valid(old('bestScore')) ? old('bestScore') : 0;
      const history = old('gameHistory');
      if (Array.isArray(history)) {
        data.history = history.map(item => {
          try { return JSON.parse(item); } catch { return null; }
        }).filter(recordOK);
      }
      for (const [k, source] of Object.entries({dark:'isDarkMode',sound:'soundEnabled',vibrate:'hapticsEnabled'})) {
        const value = old(source);
        if (typeof value === 'boolean') data[k] = value;
      }
      return data;
    } catch {
      writable = false;
      get('warning').hidden = false;
      return defaults;
    }
  }

  let profile = read();
  function save() {
    if (!writable) return;
    try { localStorage.setItem(storageKey, JSON.stringify(profile)); }
    catch { get('warning').hidden = false; }
  }

  const deck = get('cards');
  const start = get('start');
  const hint = get('hint');
  const pause = get('pause');
  const status = text => { get('notice').textContent = text; };
  const buttons = () => [...deck.children];
  const effects = {};
  function effect(name) {
    if (profile.vibrate && navigator.vibrate) navigator.vibrate(20);
    if (!profile.sound) return;
    const audio = effects[name] ||= new Audio('/memory-match/assets/assets/sounds/' + name + '.wav');
    audio.currentTime = 0;
    audio.play().catch(() => {});
  }

  let level = 0, theme = 0, phase, remaining, moves, streak, longest;
  let first, second, used, timer, delay, deadline;
  let cards, matched;
  function paint() {
    const paused = phase === 'paused';
    buttons().forEach((b, i) => {
      const found = matched.has(i);
      const visible = !paused && (found || i === first || i === second || phase === 'hint');
      b.tabIndex = phase === 'active' && !found ? 0 : -1;
      b.className = visible ? (found ? 'found' : 'shown') : '';
      b.textContent = visible ? cards[i] : '?';
      b.setAttribute('aria-label', ui.card + ' ' + (i + 1) + ' · ' +
        (visible ? cards[i] + (found ? ' · ' + ui.pair : '') : ui.hidden));
      b.setAttribute('aria-disabled', String(phase !== 'active' || visible));
    });
    get('moves').textContent = moves;
    get('combo').textContent = streak;
    get('clock').textContent = remaining + ' s';
    hint.disabled = used || phase !== 'active' || second !== null;
    hint.textContent = used ? ui.used : ui.hint;
    pause.disabled = !paused && phase !== 'active';
    pause.textContent = paused ? ui.resume : ui.pause;
    start.textContent = phase === 'ready' ? ui.start : phase === 'done' ? ui.replay : ui.restart;
  }

  function stop() {
    clearInterval(timer);
    clearTimeout(delay);
  }

  function reset() {
    stop();
    remaining = seconds[level];
    moves = streak = longest = 0;
    used = false;
    first = second = null;
    matched = new Set();
    phase = 'ready';
    const faces = pictures[theme].slice(0, 6 + 2 * level);
    cards = faces.concat(faces);
    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    deck.replaceChildren(...cards.map((_, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.onclick = () => flip(i);
      return button;
    }));
    status(ui.levels[level] + ' · ' + ui.themes[theme]);
    paint();
  }

  function finish(win) {
    stop();
    phase = 'done';
    const score = win ? Math.max(0, 1000 + longest * 50 - moves * 5 -
      (seconds[level] - remaining) * 2) * [1,2,3,5][level] : 0;
    if (writable) profile = read();
    if (win) profile.wins[level]++;
    profile.best = Math.max(profile.best, score);
    profile.history.unshift({date:new Date().toISOString(), difficulty:level, moves, score, isWin:win});
    profile.history = profile.history.filter(r => Date.now() - Date.parse(r.date) < 365 * 86400000);
    save();
    if (win) effect('win');
    status((win ? ui.won : ui.lost) + ' ' + ui.score + ' ' + score);
    paint();
    start.focus({preventScroll:true});
    board.scrollIntoView({block:'nearest', behavior:'instant'});
  }

  function tick() {
    remaining = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
    get('clock').textContent = remaining + ' s';
    if (!remaining) finish(false);
  }

  function run() {
    phase = 'active';
    deadline = performance.now() + remaining * 1000;
    timer = setInterval(tick, 200);
    status(first === null ? ui.choose : ui.second);
    paint();
    deck.querySelector('[aria-disabled=false]')?.focus({preventScroll:true});
    board.scrollIntoView({block:'center', behavior:'instant'});
  }

  function suspend() {
    if (!['active','hint'].includes(phase)) return;
    tick();
    if (phase === 'done') return;
    stop();
    if (second !== null || phase === 'hint') first = second = null;
    phase = 'paused';
    status(ui.pause);
    paint();
  }

  function flip(i) {
    if (phase !== 'active' || matched.has(i) || first === i || second === i) return;
    tick();
    if (phase === 'done') return;
    clearTimeout(delay);
    if (second !== null) first = second = null;
    if (first === null) {
      first = i;
      status(ui.second);
    } else {
      moves++;
      second = i;
      if (cards[first] === cards[i]) {
        matched.add(first).add(i);
        longest = Math.max(longest, ++streak);
        first = second = null;
        if (matched.size === cards.length) return finish(true);
        effect('match');
        status(ui.match);
      } else {
        streak = 0;
        effect('mismatch');
        status(ui.miss);
        delay = setTimeout(() => { first = second = null; paint(); }, 200);
      }
    }
    paint();
  }

  start.onclick = () => { reset(); run(); };
  pause.onclick = () => phase === 'paused' ? run() : suspend();
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); });
  window.addEventListener('pagehide', suspend);
  hint.onclick = () => {
    if (phase !== 'active' || used || second !== null) return;
    used = true;
    first = null;
    phase = 'hint';
    status(ui.look);
    paint();
    delay = setTimeout(() => {
      phase = 'active';
      status(ui.choose);
      paint();
      deck.firstChild.focus({preventScroll:true});
    }, 1500);
  };

  function menu(id, names, locks, selected) {
    const select = get(id);
    select.replaceChildren(...names.map((name, i) => {
      const [d, n] = locks[i];
      const locked = profile.wins[d] < n;
      const requirement = ui.wins + ' · ' + ui.levels[d] + ' ' + profile.wins[d] + '/' + n;
      const option = new Option(locked ? name + ' — ' + requirement : name, i);
      option.disabled = locked;
      return option;
    }));
    select.value = selected;
  }

  get('settings').onclick = () => {
    suspend();
    menu('level', ui.levels, [[0,0],[0,3],[1,5],[2,5]], level);
    menu('theme', ui.themes, gates, theme);
    get('options').showModal();
  };
  get('options').onclose = () => {
    const next = Number(get('level').value);
    const skin = Number(get('theme').value);
    if (level !== next || theme !== skin) {
      level = next;
      theme = skin;
      reset();
    }
  };
  function palette() { board.classList.toggle('night', profile.dark); }
  get('vibrate').parentElement.hidden = !navigator.vibrate;
  for (const name of ['dark','vibrate','sound']) {
    const input = get(name);
    input.checked = profile[name];
    input.onchange = () => {
      if (writable) profile = read();
      profile[name] = input.checked;
      palette();
      save();
    };
  }
  const day = date => [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'),
    String(date.getDate()).padStart(2,'0')].join('-');
  function records() {
    const items = profile.history.filter(r => !get('day').value || day(new Date(r.date)) === get('day').value);
    get('log').replaceChildren(...items.map(r => {
      const li = document.createElement('li');
      li.textContent = [new Date(r.date).toLocaleString(document.documentElement.lang),
        ui.levels[r.difficulty], r.isWin ? ui.won : ui.lost, ui.moves + ' ' + r.moves,
        ui.score + ' ' + r.score].join(' · ');
      return li;
    }));
    if (!items.length) get('log').textContent = ui.empty;
  }
  get('day').onchange = records;
  get('history').onclick = () => {
    suspend();
    get('summary').textContent = ui.best + ' ' + profile.best + ' · ' +
      ui.levels.map((name,i) => name + ' ' + profile.wins[i]).join(' · ');
    get('day').value = '';
    records();
    get('records').showModal();
  };
  palette();
  reset();
  board.hidden = false;
})();
