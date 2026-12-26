// Short original sound effects synthesised with WebAudio (no recordings).
let ctx = null, out = null;

/** Call from a tap, so the browser allows sound later. */
export function unlock() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    ctx = new AC();
    out = ctx.createDynamicsCompressor(); // keeps the loud effects from crackling
    out.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function note(at, freq, dur, type = 'triangle', peak = 0.25, to = freq) {
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + dur);
}

function noise(at, dur, peak, freq) {
  const t = ctx.currentTime + at, buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
  buf.getChannelData(0).forEach((_, i, a) => { a[i] = Math.random() * 2 - 1; });
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq;
  g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(out); s.start(t);
}

const SOUNDS = {
  // "ตึ้ง!" a drum thump with a bright bell on top, loud enough to be heard over a song
  hit() { note(0, 220, 0.25, 'sine', 0.9, 55); noise(0, 0.06, 0.9, 1800); note(0, 660, 0.1, 'square', 0.25, 330); note(0.03, 1568, 0.3, 'triangle', 0.45); },
  clap() { for (const at of [0, 0.018, 0.036]) noise(at, 0.1, 1, 1500); note(0.03, 1568, 0.25, 'triangle', 0.3); },
  swipe() { noise(0, 0.22, 0.5, 2500); note(0, 500, 0.2, 'sawtooth', 0.08, 1800); },
  drumroll() { for (let i = 0; i < 34; i++) noise(i * 0.05, 0.07, 0.15 + i * 0.012, 260); },
  fanfare() {
    [[0, 523], [0.14, 659], [0.28, 784], [0.46, 1047], [0.72, 784], [0.86, 1047]].forEach(([at, f]) => note(at, f, at > 0.8 ? 0.9 : 0.22, 'square', 0.14));
    [523, 659, 784].forEach((f) => note(0.86, f, 1.1, 'triangle', 0.16));
    noise(0.86, 1.4, 0.35, 7000);                                  // cymbal
    for (let i = 0; i < 60; i++) noise(0.9 + Math.random() * 1.8, 0.06, 0.12, 1200 + Math.random() * 1500); // applause
  },
  cheer() { note(0, 523, 0.16); note(0.14, 659, 0.16); note(0.28, 784, 0.4); },
};

export function play(name) {
  if (!ctx || ctx.state !== 'running') return;
  SOUNDS[name]?.();
}
