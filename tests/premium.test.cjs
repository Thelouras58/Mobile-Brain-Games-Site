const test = require('node:test');
const assert = require('node:assert/strict');
const {create} = require('../js/premium.js');

test('unknown previews and malformed choices cannot change a session', () => {
  assert.throws(() => create('unknown', 7));
  assert.throws(() => create('focus-finder', NaN));
  for (const game of ['focus-finder', 'memory-flow', 'rule-switcher']) {
    const round = create(game, 0);
    assert.equal(round.choose(0), false);
    round.advance();
    if (game === 'memory-flow') round.advance();
    const before = structuredClone(round.state);
    for (const choice of [-1, undefined, null, '0', 0.5, Infinity, 20, NaN]) {
      assert.equal(round.choose(choice), false);
    }
    assert.equal(round.advance(), false);
    assert.deepEqual(round.state, before);
    assert.deepEqual(create(game, 0).state.phase, 'intro');
  }
});

function finished(round, count) {
  assert.equal(round.state.phase, 'done');
  assert.equal(round.state.correct, count);
  const snapshot = structuredClone(round.state);
  assert.equal(round.advance(), false);
  assert.equal(round.choose(0), false);
  assert.deepEqual(round.state, snapshot);
}

test('Focus Finder has exact counts, no extra matches and one credit per target', () => {
  const boards = new Set();
  for (let seed = 0; seed < 200; seed++) {
    const round = create('focus-finder', seed);
    const s = round.state;
    for (const size of [3, 4, 5]) {
      round.advance();
      boards.add(s.choices.join(','));
      assert.equal(s.choices.length, 16);
      const hits = s.choices.flatMap((v,i) => v === s.target ? [i] : []);
      assert.equal(hits.length, size);
      round.choose(s.choices.findIndex(v => v !== s.target));
      assert.equal(s.hits.size, 0);
      for (const i of hits) {
        assert.equal(s.phase, 'choose');
        assert.ok(round.choose(i));
        assert.equal(round.choose(i), false);
      }
    }
    assert.equal(s.attempts, 15);
    finished(round, 12);
  }
  assert.ok(boards.size > 500);
});

test('Rule Switcher requires consecutive matches, uses unambiguous bins and locks feedback', () => {
  for (let seed = 0; seed < 200; seed++) {
    const round = create('rule-switcher', seed);
    const s = round.state;
    const error = seed % 2;
    for (let i = 0; i < 8 + error; i++) {
      round.advance();
      assert.deepEqual([...s.choices].sort(), [0,1,2]);
      assert.notEqual(s.card.color, s.card.shape);
      const expected = error ? 'cccccsscc' : 'cccssccs';
      assert.equal(s.rule[0], expected[i]);
      const wrong = error && i === 1;
      const bin = wrong ? s.card.shape : s.card[s.rule];
      assert.ok(round.choose(s.choices.indexOf(bin)));
      assert.equal(round.choose(0), false);
      if (wrong) assert.equal(s.streak, 0);
    }
    finished(round, 8);
  }
});

test('Memory Flow retries the same target and carries the other icon exactly once', () => {
  const seen = new Set();
  for (let seed = 0; seed < 200; seed++) {
    const round = create('memory-flow', seed);
    const s = round.state;
    round.advance();
    assert.equal(s.phase, 'reveal');
    assert.equal(round.choose(0), false);
    let expected = s.target;
    for (let i = 0; i < 6; i++) {
      round.advance();
      if (seed % 2 && i === 2) {
        round.choose(s.choices.findIndex(v => v !== expected));
        assert.equal(s.correct, 2);
        assert.equal(round.choose(0), false);
        round.advance();
        assert.equal(s.phase, 'reveal');
        assert.equal(s.target, expected);
        round.advance();
      }
      assert.equal(new Set(s.choices).size, 2);
      const hit = s.choices.indexOf(expected);
      assert.ok(hit >= 0);
      seen.add(hit);
      expected = s.choices[1-hit];
      round.choose(hit);
      assert.equal(s.target, expected);
      assert.equal(round.choose(hit), false);
    }
    finished(round, 6);
  }
  assert.equal(seen.size, 2);
});
