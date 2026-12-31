// The same game works on a silent, offline host. No AudioContext or network
// request for music until a gesture authorizes the selected sound channels.
(() => {
  'use strict';
  let ctx, music, effects, track, buffer, loading, musicOn = false, fxOn = false;
  const voices = new Set();
  function silence() {
    if (track) { track.stop(); track.disconnect(); track = null; }
  }
  function startMusic() {
    if (!musicOn || track || !ctx || document.hidden) return;
    if (buffer) {
      track = ctx.createBufferSource();
      track.buffer = buffer;
      track.loop = true;
      track.connect(music);
      track.start();
      return;
    }
    if (loading) return;
    loading = fetch('lantern-bay.mp3', {credentials:'omit'})
      .then(response => {
        if (!response.ok) throw new Error('Audio unavailable');
        return response.arrayBuffer();
      })
      .then(bytes => ctx.decodeAudioData(bytes))
      .then(decoded => { buffer = decoded; startMusic(); })
      .catch(() => {})
      .finally(() => { loading = null; });
  }
  function channels(bits) {
    musicOn = !!(bits & 1);
    fxOn = !!(bits & 2);
    if (!musicOn) silence();
    if (!fxOn) {
      for (const voice of voices) {voice.disconnect(); voice.stop();}
      voices.clear();
      last = -1;
    }
    if (!ctx && (musicOn || fxOn)) {
      const engine = window.AudioContext || window.webkitAudioContext;
      if (!engine) return;
      ctx = new engine();
      music = ctx.createGain(); music.gain.value = 0.53; music.connect(ctx.destination);
      effects = ctx.createGain(); effects.connect(ctx.destination);
    }
    if (!ctx) return;
    effects.gain.value = fxOn ? 1 : 0;
    if (musicOn || fxOn) {
      ctx.resume().then(startMusic).catch(() => {});
    } else ctx.suspend().catch(() => {});
  }
  // Soft wooden taps, glass drops and a little two-note delivery bell.
  let last = -1;
  function cue(name) {
    if (!ctx || !fxOn || document.hidden || ctx.currentTime-last < 0.045) return;
    const notes = {
      stone:[[430,720,.18,.066]], fox:[[205,118,.077,.075]],
      row:[[310,170,.12,.05]], undo:[[460,270,.13,.052]],
      blocked:[[170,145,.08,.033]], handoff:[[485,660,.19,.065],[885,890,.29,.042,.11]],
      delivered:[[528,524,.38,.062],[792,785,.6,.05,.16]],
      stamp:[[758,802,.2,.065]], preview:[[523,520,.23,.06]],
    }[name];
    if (!notes) return;
    last = ctx.currentTime;
    for (const [hz,end,duration,level,delay=0] of notes) {
      const t = ctx.currentTime + delay, voice = ctx.createOscillator(), env = ctx.createGain();
      voice.frequency.setValueAtTime(hz,t);
      voice.frequency.exponentialRampToValueAtTime(end,t+duration);
      env.gain.setValueAtTime(0,t);
      env.gain.linearRampToValueAtTime(level,t+.009);
      env.gain.exponentialRampToValueAtTime(.00001,t+duration);
      voice.connect(env); env.connect(effects);
      voices.add(voice);
      voice.onended = () => {voices.delete(voice);voice.disconnect();env.disconnect();};
      voice.start(t);voice.stop(t+duration+.01);
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {});
    else if (musicOn || fxOn) ctx.resume().then(startMusic).catch(() => {});
  });
  window.moonpostSignal = (name,value) => {
    if (name === 'audio') channels(value);
    else if (name === 'consent') window.moonpostConsent?.(value === 1);
    else if (name.startsWith('event.')) window.moonpostEvent?.(name.slice(6),value);
    else cue(name);
  };
})();
