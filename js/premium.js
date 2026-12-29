'use strict';

// The model has no timers or browser storage. A fresh seed starts each preview.
const previews = (() => {
  const icons = ['star', 'heart', 'moon', 'bolt', 'plus', 'triangle'];
  const colors = ['Red', 'Blue', 'Green'];
  const shapes = ['square', 'circle', 'triangle'];

  function create(game, seed) {
    if (!['focus-finder', 'rule-switcher', 'memory-flow'].includes(game) ||
        !Number.isSafeInteger(seed)) throw new TypeError('Invalid preview');
    function random(n) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor(seed / 4294967296 * n);
    }
    function shuffle(items) {
      for (let i = items.length - 1; i > 0; i--) {
        const j = random(i + 1);
        [items[i], items[j]] = [items[j], items[i]];
      }
      return items;
    }
    const state = { game, phase: 'intro', correct: 0, attempts: 0, board: 0,
      streak: 0, rule: 'color', choices: [], message: '' };
    function other(icon) {
      return icons[(icons.indexOf(icon) + 1 + random(icons.length - 1)) % icons.length];
    }
    function board() {
      state.board++;
      state.target = state.target ? other(state.target) : icons[random(icons.length)];
      state.total = state.board + 2;
      state.hits = new Set();
      state.choices = shuffle(Array.from({length: 16}, (_, i) =>
        i < state.total ? state.target : other(state.target)));
      state.phase = 'choose';
    }
    function card() {
      // Every card has a different answer under the other rule.
      const color = random(3);
      state.card = { color, shape: (color + 1 + random(2)) % 3 };
      state.choices = state.correct >= 4 ? shuffle([0, 1, 2]) : [0, 1, 2];
      state.phase = 'choose';
    }
    function pair() {
      state.next = other(state.target);
      state.choices = shuffle([state.target, state.next]);
      state.phase = 'choose';
    }
    function advance() {
      if (state.phase === 'intro') {
        if (game === 'focus-finder') board();
        if (game === 'rule-switcher') card();
        if (game === 'memory-flow') {
          state.target = icons[random(icons.length)];
          state.phase = 'reveal';
        }
      } else if (state.phase === 'reveal') pair();
      else if (state.phase === 'feedback') {
        if (game === 'focus-finder') board();
        if (game === 'rule-switcher') {
          if (state.switchRule) state.rule = state.rule === 'color' ? 'shape' : 'color';
          card();
        }
        if (game === 'memory-flow') {
          if (state.retry) state.phase = 'reveal';
          else pair();
        }
      } else return false;
      state.message = '';
      return true;
    }
    function choose(i) {
      if (state.phase !== 'choose' || !Number.isInteger(i) || i < 0 ||
          i >= state.choices.length || state.hits?.has(i)) return false;
      state.attempts++;
      const value = state.choices[i];
      if (game === 'focus-finder') {
        if (value !== state.target) {
          state.message = 'That’s a ' + value + '. Look for the ' + state.target + '.';
          return true;
        }
        state.hits.add(i);
        state.correct++;
        state.message = state.hits.size + ' of ' + state.total + ' found.';
        if (state.hits.size === state.total) state.phase = state.board === 3 ? 'done' : 'feedback';
      } else if (game === 'rule-switcher') {
        const expected = state.card[state.rule];
        const match = value === expected;
        if (match) state.correct++;
        state.streak = match ? state.streak + 1 : 0;
        state.switchRule = state.streak === (state.switched ? 2 : 3);
        if (state.switchRule) {
          state.switched = true;
          state.streak = 0;
        }
        state.message = (match ? 'Correct! ' : 'Match by ' + state.rule + ' — ') +
          colors[expected] + ' ' + shapes[expected] + '.' +
          (state.switchRule ? ' Next, switch to ' + (state.rule === 'color' ? 'shape' : 'color') + '.' : '');
        state.phase = state.correct === 8 ? 'done' : 'feedback';
      } else {
        state.retry = value !== state.target;
        if (state.retry) {
          state.message = 'The previous icon was the ' + state.target + '. See it again, then retry.';
        } else {
          state.correct++;
          state.target = state.next;
          state.message = 'Correct! Remember the ' + state.target + ' for the next pair.';
        }
        state.phase = state.correct === 6 ? 'done' : 'feedback';
      }
      return true;
    }
    return {state, advance, choose};
  }
  return {create, colors, shapes};
})();

if (typeof module !== 'undefined') module.exports = previews;
if (typeof document !== 'undefined') setupPreviews();

function setupPreviews() {
  const byId = id => document.getElementById(id);
  const dialog = byId('preview');
  if (!dialog.showModal) return;
  const stage = byId('stage');
  const advance = byId('advance');
  let round;
  let seed = Date.now() >>> 0;
  let previousTap;
  const icon = name => `<svg viewBox="0 0 48 48" aria-hidden="true"><use href="#${name}"/></svg>`;
  function shape(color, index) {
    const name = previews.shapes[index];
    return `<span class="piece tone-${color}">${icon(name)}<span>${previews.colors[color]} ${name}</span></span>`;
  }
  function render() {
    const s = round.state;
    const done = s.phase === 'done';
    const meter = byId('meter');
    meter.hidden = s.phase === 'intro';
    meter.max = {'focus-finder':12, 'rule-switcher':8, 'memory-flow':6}[s.game];
    meter.value = s.correct;
    dialog.dataset.gameType = s.game;
    let label = 'Start game';
    let html;
    if (s.phase === 'intro') {
      html = '<p></p>';
      if (s.game === 'memory-flow') {
        html += `<div class="example" aria-hidden="true">${icon('moon')} → ${icon('moon')} + ${icon('heart')} → ${icon('heart')}</div>`;
      }
      if (s.game === 'rule-switcher') {
        html += shape(0, 1) + '<p>The rule changes after three correct sorts in a row, then every two. A miss resets the streak.</p>';
      }
    } else if (done) {
      const unit = {'focus-finder':'targets found', 'rule-switcher':'cards sorted', 'memory-flow':'pairs matched'}[s.game];
      html = `<h3>Preview complete!</h3><p>${s.correct} ${unit} in ${s.attempts} choices.</p>`;
      label = 'Play again';
    } else if (s.phase === 'reveal') {
      html = `<h3>Remember this icon</h3><div class="piece">${icon(s.target)}${s.target}</div>`;
      label = 'Show pair';
    } else {
      let cue;
      let options;
      if (s.game === 'focus-finder') {
        cue = `Board ${s.board} of 3 · Find ${s.total} <span class="target">${icon(s.target)} ${s.target === 'plus' ? 'plus signs' : s.target + 's'}</span>`;
        options = s.choices.map((name, i) => {
          const found = s.hits.has(i);
          return `<button type="button" aria-label="${name}${found ? ', found' : ''}" ${found ? 'disabled' : ''}>${icon(name)}${found ? '✓' : ''}</button>`;
        });
        label = 'Next board';
      } else if (s.game === 'rule-switcher') {
        cue = `${s.correct} of 8 · Sort by ${s.rule.toUpperCase()}`;
        options = s.choices.map(i => `<button type="button">${shape(i, i)}</button>`);
        label = 'Next card';
      } else {
        cue = `${s.correct} of 6 · Which icon did you see before?`;
        options = s.choices.map(name => `<button type="button">${icon(name)}${name}</button>`);
        label = s.retry ? 'See icon again' : 'Next pair';
      }
      html = `<h3>${cue}</h3>` + (s.card ? shape(s.card.color, s.card.shape) : '') +
        `<div class="choices ${s.game}">${options.join('')}</div>`;
    }
    stage.innerHTML = html;
    if (s.phase === 'intro') stage.querySelector('p').textContent = byId(s.game).querySelector('p').textContent;
    const buttons = [...stage.querySelectorAll('button')];
    if (s.phase === 'feedback' && s.card) {
      buttons[s.choices.indexOf(s.card[s.rule])].classList.add('answer');
    }
    buttons.forEach(button => { if (s.phase !== 'choose') button.disabled = true; });
    byId('feedback').textContent = done ? '' : s.message;
    byId('finished').hidden = !done;
    byId('restart').hidden = done || s.phase === 'intro';
    advance.hidden = s.phase === 'choose';
    advance.textContent = label;
    dialog.dataset.phase = s.phase;
    const prompt = stage.querySelector('h3, p');
    prompt.id = 'preview-prompt';
    stage.setAttribute('aria-labelledby', 'preview-prompt');
    const detail = stage.querySelector(':scope > .piece, h3 + p');
    if (detail) {
      detail.id = 'preview-detail';
      stage.setAttribute('aria-describedby', 'preview-detail');
    } else stage.removeAttribute('aria-describedby');
    stage.tabIndex = -1;
    stage.focus({preventScroll:true});
    dialog.scrollTop = 0;
  }
  function start(id) {
    // Consecutive seeds are spread out so the opening icon varies on replay.
    seed = (seed + 997) >>> 0;
    round = previews.create(id, seed);
    byId('game-name').textContent = byId(id).querySelector('h3').lastChild.textContent.trim();
    if (!dialog.open) dialog.showModal();
    render();
  }
  document.querySelectorAll('[data-game]').forEach(button => {
    button.hidden = false;
    button.onclick = () => start(button.dataset.game);
  });
  // A transition can put another control directly under the second tap.
  // Keep separate tiles responsive and leave keyboard activation alone.
  dialog.addEventListener('click', event => {
    if (!event.detail) return;
    const {clientX: x, clientY: y, timeStamp: time} = event;
    if (previousTap && time - previousTap.time < 300 &&
        Math.hypot(x - previousTap.x, y - previousTap.y) < 28) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    previousTap = {x, y, time};
  }, true);

  // A same-page Back from #previews must not leave a modal over the hero.
  function closePreview() {
    if (dialog.open) dialog.close();
  }
  window.addEventListener('popstate', closePreview);
  window.addEventListener('pagehide', closePreview);
  dialog.addEventListener('keydown', e => {
    if (e.repeat && ['Enter', ' '].includes(e.key)) e.preventDefault();
  });
  stage.onclick = event => {
    const button = event.target.closest('button');
    if (!button || button.disabled || button.hasAttribute('aria-disabled')) return;
    const index = [...stage.querySelectorAll('button')].indexOf(button);
    if (!round.choose(index)) return;
    const s = round.state;
    if (s.phase !== 'choose') return render();
    // Keep the search board and focus position stable between hits.
    byId('meter').value = s.correct;
    byId('feedback').textContent = s.message;
    if (s.hits.has(index)) {
      button.setAttribute('aria-label', s.target + ', found');
      button.append('✓');
      button.setAttribute('aria-disabled', 'true');
    }
  };
  advance.onclick = () => {
    if (advance.hidden) return;
    if (round.state.phase === 'done') start(round.state.game);
    else if (round.advance()) render();
  };
  byId('restart').onclick = () => start(round.state.game);
  byId('close').onclick = () => dialog.close();
  byId('another').onclick = () => {
    dialog.close();
    byId('choose').focus();
  };
  dialog.onclose = () => {
    if (dialog.open) return;
    round = null;
    previousTap = null;
    stage.replaceChildren();
  };
}
