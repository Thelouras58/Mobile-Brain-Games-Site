(() => {
  const game = document.getElementById('practice');
  const labels = game.dataset.messages ? JSON.parse(game.dataset.messages) : {
    round: 'Round {n} of {total}', ready: 'Watch first, then repeat the pattern.',
    watch: 'Watch · {n} tiles', watching: 'Watching…', recall: 'Your turn · {n} tiles',
    again: 'Watch again', lit: 'Watch · Tile {n}', turn: 'Your turn',
    error: 'Step {n} was {target}. You chose {pick}. Try the same pattern again.',
    retry: 'Retry round', complete: 'All five rounds complete!', matched: 'Pattern matched!',
    replay: 'Play again', next: 'Next round'
  };
  function formatMessage(key, n, pick, target) {
    return labels[key].replace('{n}', n).replace('{total}', patterns[set].length)
      .replace('{pick}', pick).replace('{target}', target);
  }
  const tiles = [...game.querySelectorAll('#tiles button')];
  const action = game.querySelector('#action');
  const start = action.textContent;
  const message = game.querySelector('#message');
  const round = game.querySelector('#round');
  const patterns = [
    ['268', '7146', '95382', '428167', '7395218'],
    ['483', '2954', '61753', '835172', '3916482'],
    ['751', '6297', '81364', '574293', '2684159']
  ];
  let set = 0;
  let index = 0;
  let phase;
  let timer;
  let answer;

  function display(state, text, label) {
    phase = state;
    game.querySelector('#reset').disabled = state === 'ready';
    round.textContent = formatMessage('round', index + 1);
    message.textContent = text;
    action.textContent = label;
    action.setAttribute('aria-disabled', String(state === 'watch'));
    for (const tile of tiles) {
      tile.setAttribute('aria-disabled', String(state !== 'recall'));
      tile.tabIndex = state === 'recall' ? 0 : -1;
    }
  }

  function centerBoard() {
    const target = game.offsetHeight > window.innerHeight ? game.querySelector('#tiles') : game;
    target.scrollIntoView({ block: 'center', behavior: 'instant' });
  }

  function reset() {
    clearTimeout(timer);
    index = 0;
    tiles.forEach(tile => tile.className = '');
    display('ready', labels.ready, start);
    if (!game.hidden) action.focus();
  }

  function demonstrate() {
    clearTimeout(timer);
    answer = '';
    const sequence = patterns[set][index];
    tiles.forEach(tile => tile.className = '');
    action.focus({ preventScroll: true });
    display('watch', formatMessage('watch', sequence.length), labels.watching);
    centerBoard();
    // Schedule just one step at a time so a reset cancels the entire demonstration.
    function show(position) {
      tiles.forEach(tile => tile.className = '');
      if (position === sequence.length) {
        display('recall', formatMessage('recall', sequence.length), labels.again);
        if (document.activeElement === action) tiles[0].focus({ preventScroll: true });
        return;
      }
      const number = sequence[position];
      tiles[number - 1].className = 'lit';
      message.textContent = formatMessage('lit', number);
      timer = setTimeout(() => show(position + 1), 1100);
    }
    timer = setTimeout(() => show(0), 700);
  }

  function pick(tile) {
    if (phase !== 'recall' || tile.classList.contains('picked')) return;
    const number = tile.textContent;
    const sequence = patterns[set][index];
    if (number !== sequence[answer.length]) {
      tile.className = 'miss';
      const error = formatMessage('error', answer.length + 1, number, sequence[answer.length]);
      display('retry', error, labels.retry);
    } else {
      answer += number;
      tile.className = 'picked';
      const path = answer.split('').join(' → ');
      if (answer !== sequence) {
        message.textContent = labels.turn + ' · ' + path + ' (' + answer.length + '/' + sequence.length + ')';
        return;
      }
      const last = index === patterns[set].length - 1;
      const result = (last ? labels.complete : labels.matched) + ' ' + path;
      display(last ? 'complete' : 'next', result, last ? labels.replay : labels.next);
    }
    action.focus();
  }

  game.querySelector('#reset').addEventListener('click', reset);
  action.addEventListener('click', () => {
    if (phase === 'watch') return;
    if (phase === 'next') index++;
    if (phase === 'complete') {
      set = (set + 1) % patterns.length;
      index = 0;
    }
    demonstrate();
  });
  tiles.forEach(tile => tile.addEventListener('click', () => pick(tile)));
  game.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.repeat && /^(Enter| |[1-9])$/.test(event.key)) {
      event.preventDefault();
      return;
    }
    if (/^[1-9]$/.test(event.key)) pick(tiles[Number(event.key) - 1]);
  });

  reset();
  game.hidden = false;
})();
