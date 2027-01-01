// Prepare a silent context after page load. Only a gesture creates an output graph.
window.addEventListener('load', () => {
  if (ctx || !window.AudioContext) return;
  try {
    ctx = new AudioContext({latencyHint:'interactive'});
    ctx.suspend().catch(()=>{});
  } catch (_) {ctx = null;} // Retry during the first gesture.
}, {once:true});
let ctx, bus;
const curve = Float32Array.from({length:2049}, (_,n) => {
  const x = n/1024-1, a = Math.abs(x);
  return a < .6 ? x : Math.sign(x)*(.6+.34*Math.tanh((a-.6)/.34));
});
const partials = [];
[1,.49,.29,.17,.085,.065,.054,.035,.04,.026].forEach((a,k) => {
  const n=k+1, stiffness=Math.sqrt(1+.000065*(n*n-1));
  const strings=n<=3 ? [[0,.6],[-.00095,.2],[.00095,.2]] : [[0,1]];
  for(const [offset,share] of strings) {
    partials.push([n*stiffness*(1+offset),a*share,3.85+k*1.2+Math.max(0,k-4)*14]);
  }
});
function silence() {
  if (bus) bus.disconnect();
  bus = null;
}
function arm() {
  if (!ctx || ctx.state === 'closed') {
    bus = null;
    ctx = new AudioContext({latencyHint: 'interactive'});
  }
  ctx.resume().catch(()=>{});
}
function riverTone(i, level = 1) {
  arm();
  if (!bus) {
    bus = ctx.createGain();
    // Unity response for ordinary playing. Limit dense overlapping attacks.
    const limit = ctx.createWaveShaper();
    limit.curve = curve;
    bus.connect(limit).connect(ctx.destination);
  }
  const t = ctx.currentTime;
  // Same partial weights and decay constants as the native PCM generator.
  partials.forEach(([ratio,a,decay]) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = 440 * 2 ** ((i-9) / 12) * ratio;
    const peak = .135 * a * level;

    g.gain.setValueAtTime(0,t);
    g.gain.linearRampToValueAtTime(peak,t+.003);
    const fall=Math.min(.967,15/decay);
    g.gain.exponentialRampToValueAtTime(peak*Math.exp(-decay*fall),t+.003+fall);
    g.gain.linearRampToValueAtTime(0,t+1);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t+1);
  });
}
