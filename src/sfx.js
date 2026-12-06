// Dominic's signature walk, synthesised (no audio files):
//   swish-swish of black nylon/velcro track pants + velcro crackle + keychain jingle + soft footstep.
let ctx = null, master = null, noiseBuf = null, crackleBuf = null, muted = false;

function init() {
  if (ctx) return true;
  try {
    ctx = new AudioContext();
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    const n = ctx.sampleRate;
    noiseBuf = ctx.createBuffer(1, n, n);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    // velcro: dense random clicks of varying size (that tearing "krrrk")
    crackleBuf = ctx.createBuffer(1, n, n);
    const c = crackleBuf.getChannelData(0);
    for (let i = 0; i < n; i++) c[i] = Math.random() < 0.06 ? (Math.random() * 2 - 1) * (0.4 + Math.random() * 0.6) : 0;
    return true;
  } catch (_) { return false; }
}

function noiseBurst(buf, { t, dur, gain, type = 'bandpass', freq = 2000, q = 1, freqEnd, attack = 0.02 }) {
  const src = ctx.createBufferSource(); src.buffer = buf;
  src.playbackRate.value = 0.9 + Math.random() * 0.2;
  const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * 0.8, dur + 0.05);
}

// one metallic "tink": a few inharmonic partials, like small keys hitting each other
function tink(t, gain) {
  const f0 = 2300 + Math.random() * 1900;
  for (const [mul, a] of [[1, 1], [2.76, 0.5], [5.4, 0.28], [8.9, 0.12]]) {
    if (f0 * mul > Math.min(18000, ctx.sampleRate * 0.45)) continue;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f0 * mul * (0.99 + Math.random() * 0.02);
    const g = ctx.createGain(); const dec = 0.05 + Math.random() * 0.12;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * a, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    o.connect(g).connect(master); o.start(t); o.stop(t + dec + 0.02);
  }
}

function jingle(t, intensity) {
  const n = 2 + Math.floor(Math.random() * 3 + intensity * 3);
  let tt = t;
  for (let i = 0; i < n; i++) { tt += 0.012 + Math.random() * 0.05; tink(tt, (0.025 + Math.random() * 0.03) * (0.6 + intensity)); }
}

export function createSfx() {
  let leg = 0, idleJingleArmed = false, wasMoving = false;
  return {
    unlock() { if (init() && ctx.state !== 'running') ctx.resume(); },
    toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.9; },
    step(run) {
      if (muted || !init()) return;
      if (ctx.state === 'suspended') ctx.resume();
      const t = ctx.currentTime + 0.005;
      leg ^= 1;
      const k = run ? 1.25 : 1;
      // nylon swish: legs brushing past each other (alternating pitch, so it goes swish-swosh)
      noiseBurst(noiseBuf, { t, dur: run ? 0.13 : 0.18, gain: 0.11 * k, freq: leg ? 2600 : 1900, freqEnd: leg ? 4200 : 3100, q: 1.4, attack: 0.03 });
      // velcro crackle riding on the swish
      noiseBurst(crackleBuf, { t: t + 0.01, dur: run ? 0.1 : 0.14, gain: 0.16 * k, type: 'highpass', freq: 1800, q: 0.7, attack: 0.015 });
      // soft footfall
      noiseBurst(noiseBuf, { t, dur: 0.07, gain: 0.07 * k, type: 'lowpass', freq: 380, q: 0.8, attack: 0.004 });
      // keys bounce on every other step (both when running)
      if (run || leg) jingle(t + 0.03, run ? 0.9 : 0.45);
      idleJingleArmed = true;
    },
    update(dt, speed, avatar) {
      const moving = speed > 0.05;
      // when Dominic stops, the keys swing out and settle with a last little jingle
      if (wasMoving && !moving && idleJingleArmed && !muted && init()) { jingle(ctx.currentTime + 0.06, 0.35); idleJingleArmed = false; }
      wasMoving = moving;
    },
  };
}
