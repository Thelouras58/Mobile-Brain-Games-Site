const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('privacy/policy-choice.js','utf8');

test('No request on load or decline, one on opt-in, stop on withdrawal', () => {
  const buttons = {}, scripts = [], state = {}, win = {addEventListener(){}};
  let reloads = 0;
  const location = {origin:'https://mobilebraingames.com', pathname:'/privacy/quick-maths/', reload(){reloads++;}};
  const area = { querySelector(key) {
    if (key === '[role=status]') return state;
    return {addEventListener(name,cb){buttons[key] = cb;}};
  }};
  const document = {querySelector:()=>area, createElement:()=>({}), head:{appendChild(el){scripts.push(el);}},cookie:'mbgpolicy_ga=example'};
  vm.runInNewContext(source, {document,location,window:win});
  buttons['[data-deny]']();
  assert.equal(scripts.length,0);
  document.cookie = 'mbgpolicy_ga=example';
  assert.equal(win.dataLayer,undefined);
  buttons['[data-allow]']();
  buttons['[data-allow]']();
  assert.equal(scripts.length,1);
  assert.match(scripts[0].src,/^https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=G-JT3YJPBX97$/);
  assert.equal(win.dataLayer[0][2].ad_storage,'denied');
  assert.equal(win.dataLayer[2][2].page_location,location.origin+location.pathname);
  assert.equal(win.dataLayer[2][2].cookie_expires,0);
  buttons['[data-deny]']();
  assert.equal(win['ga-disable-G-JT3YJPBX97'],true);
  assert.match(document.cookie,/Max-Age=0/);
  assert.equal(reloads,1);
});

function fixture() {
  const handlers = {}, scripts = [], deletions = [], win = { addEventListener(){} };
  const location = { pathname: '/privacy/quick-tap/', reloads: 0, reload() { this.reloads++; } };
  const area = { querySelector(key) {
    return { addEventListener(name, fn) { handlers[key] = fn; } };
  }};
  const document = {
    querySelector: () => area, createElement: () => ({}),
    head: { appendChild(el) { scripts.push(el); } },
    blocked: false,
    get cookie() {
      if (this.blocked) throw new Error('storage blocked');
      return '_ga=other; mbgpolicy_ga=abc; mbgpolicy_ga_JT3YJPBX97=def; mbgpolicy_other=keep';
    },
    set cookie(value) { deletions.push(value); }
  };
  vm.runInNewContext(source, {document, location, window: win});
  return {allow: handlers['[data-allow]'], deny: handlers['[data-deny]'],
    document, location, win, scripts, deletions};
}

test('Declining after reload clears only the current policy analytics cookies', () => {
  const f = fixture();
  f.deny();
  assert.deepEqual(f.deletions, ['mbgpolicy_ga','mbgpolicy_ga_JT3YJPBX97'].map(
    key => key + '=; Max-Age=0; Path=/privacy/quick-tap/; SameSite=Lax; Secure'));
  assert.equal(f.scripts.length, 0);
  assert.equal(f.location.reloads, 0);
});

test('Blocked cookie access prevents loading and cannot interrupt withdrawal', () => {
  const f = fixture();
  f.document.blocked = true;
  f.allow();
  f.deny();
  assert.equal(f.scripts.length, 0);
  f.document.blocked = false;
  f.allow();
  assert.equal(f.scripts.length, 1);
  f.document.blocked = true;
  f.deny();
  assert.equal(f.win['ga-disable-G-JT3YJPBX97'], true);
  assert.equal(f.location.reloads, 1);
});
