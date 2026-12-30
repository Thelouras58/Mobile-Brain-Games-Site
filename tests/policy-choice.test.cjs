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
