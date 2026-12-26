// Deterministic dance timeline: same MatchConfig -> same moves on every device.
import { MOVES, RULES_VERSION } from './moves.js';

export function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, rand) {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}

// every other move travels or jumps, so the dance keeps going round the floor
const lively = (m) => m.use.includes('jump') || m.use.includes('moveX');
function mixed(list, rand) {
  const a = shuffle(list.filter(lively), rand), b = shuffle(list.filter((m) => !lively(m)), rand), out = [];
  while (a.length || b.length) { if (a.length) out.push(a.pop()); if (b.length) out.push(b.pop()); }
  return out.reverse(); // moves are taken from the end
}

export const DIFFICULTY = {
  easy:   { th: 'ง่าย',   levels: [1],       beats: 2, minGap: 0.85 },
  normal: { th: 'ปานกลาง', levels: [1, 2],   beats: 2, minGap: 0.85 },
  hard:   { th: 'ยาก',    levels: [1, 2, 3], beats: 2, minGap: 0.75 },
};

export function makeConfig(o) {
  return { matchId: o.matchId || `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`,
    seed: o.seed ?? Math.floor(Math.random() * 2 ** 31), videoId: o.videoId || null,
    bpm: o.bpm, offset: o.offset || 0, difficulty: o.difficulty, length: o.length || 60,
    upperOnly: !!o.upperOnly, hardEnd: o.hardEnd || Infinity, movesVersion: RULES_VERSION, rulesVersion: RULES_VERSION };
}

// Returns { steps:[{index, move, start, end}], keys:[{index, step, time, pose, use}], start, end }
export function buildTimeline(cfg) {
  const d = DIFFICULTY[cfg.difficulty];
  const beat = 60 / cfg.bpm;
  let every = d.beats;
  while (every * beat < d.minGap) every *= 2;
  const gap = every * beat;
  const rand = rng(cfg.seed);
  const pool = MOVES.filter((m) => d.levels.includes(m.level) && !(cfg.upperOnly && m.legs));

  // first hit: on the beat grid, at least 5 s after the start (countdown + get ready)
  // 9 s lead-in: time to walk back to the dancing spot
  const first = cfg.offset + Math.ceil(9 / beat) * beat;
  const end = Math.min(first + cfg.length, cfg.hardEnd ?? Infinity);
  // quick moves (waves, punches) change on every beat above the easy level
  const fast = cfg.difficulty !== 'easy' && beat >= 0.4 ? beat : gap;
  const steps = [], keys = [];
  let t = first, last = null, bag = [];
  while (t < end - 0.01) {
    // every move comes out once before any repeats
    if (!bag.length) bag = mixed(pool.filter((m) => m !== last), rand);
    let move = bag.pop();
    let step_ = move.quick ? fast : gap;
    if (t + step_ * (move.keys.length - 1) > end - 0.6) {
      move = pool.find((m) => m.keys.length === 1 && m !== last);
      if (!move || t > end - 0.6) break;
      step_ = gap;
    }
    last = move;
    const step = { index: steps.length, move, start: t, end: t + step_ * move.keys.length };
    steps.push(step);
    move.keys.forEach((pose, i) => keys.push({ index: keys.length, step: step.index, time: t + step_ * i, pose, use: move.use, main: move.main }));
    t = step.end;
  }
  return { steps, keys, gap, start: first, end: t };
}
