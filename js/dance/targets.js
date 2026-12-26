// "AR beat" mode: blocks and floor tiles fly towards the player down a neon road, one action per beat:
// punch a block, kick, clap, step left or right, jump, duck, or throw both hands up.
// A block also counts when a hand or foot simply touches it on screen.
// Pure logic, no DOM. Coordinates are the RAW (unmirrored) video, x multiplied by the video aspect so
// that one unit is the same length on both axes. side +1 = the player's left (image right).
import { rng } from './timeline.js';
import { starsFor } from './scoring.js';

export const LEAD = 1.8;     // seconds a block takes to fly in
export const WINDOW = 0.6;   // an action this close to the beat counts (cameras lag, players react)

export const PACE = {
  easy:   { gap: 0.8, quick: false },
  normal: { gap: 0.8, quick: true },   // punches land on every beat
  hard:   { gap: 0.44, quick: true },  // nearly everything on every beat
};

// short routines; each comes out once before any repeats
const PHRASES = [
  ['punchL', 'punchR', 'punchL', 'punchR'],
  ['punchR', 'punchL', 'punchBoth', 'punchBoth'],
  ['stepL', 'stepR', 'stepL', 'stepR'],
  ['stepL', 'punchL', 'stepR', 'punchR'],
  ['punchBoth', 'duck', 'punchBoth', 'jump'],
  ['up', 'duck', 'up', 'duck'],
  ['jump', 'punchL', 'punchR', 'jump'],
  ['stepR', 'up', 'stepL', 'up'],
  ['punchL', 'punchL', 'punchR', 'punchR'],
  ['duck', 'jump', 'stepL', 'stepR'],
  ['clap', 'clap', 'punchL', 'punchR'],
  ['kickL', 'kickR', 'clap', 'clap'],
  ['punchBoth', 'clap', 'kickR', 'kickL'],
];
const isPunch = (type) => type.startsWith('punch') || type === 'clap'; // hand moves can follow quickly

// Where each block is when it reaches the hit line, as fractions of the picture as the player sees it
// (mirrored). The drawing layer uses the same numbers, so touching what is on screen always counts.
export const LANE = {
  punchL: [{ x: -0.34, y: 0.34 }], punchR: [{ x: 0.34, y: 0.34 }],
  punchBoth: [{ x: -0.34, y: 0.34 }, { x: 0.34, y: 0.34 }],
  up: [{ x: -0.55, y: 0.62 }, { x: 0.55, y: 0.62 }],
  clap: [{ x: 0, y: 0.34 }],
  kickL: [{ x: -0.42, y: 0.08 }], kickR: [{ x: 0.42, y: 0.08 }],
};
export const HIT_DEPTH = 0.02;
export const project = (x, d, up = 0) => {
  const s = 1 / (1 + 4 * d);
  return [0.5 + x * 0.46 * s, 0.34 + (0.91 - 0.34) * s - up * s];
};
const family = (type) => (type.startsWith('punch') ? 'punch' : type.startsWith('kick') ? 'kick' : type);
const HANDS = [15, 16, 19, 20], FEET = [27, 28, 31, 32];

export function buildTargets(cfg) {
  const p = PACE[cfg.difficulty], beat = 60 / cfg.bpm;
  let every = 1;
  while (every * beat < p.gap) every *= 2;
  const gap = every * beat;
  const fast = p.quick && beat >= 0.4 ? beat : gap;
  const rand = rng(cfg.seed);
  const first = cfg.offset + Math.ceil(7 / beat) * beat;
  const end = Math.min(first + cfg.length, cfg.hardEnd ?? Infinity);
  const specs = [];
  let bag = [], t = first, last = null;
  while (t <= end - 0.6) {
    if (!bag.length) {
      bag = [...PHRASES];
      for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    }
    for (const type of bag.pop()) {
      // punches can follow quickly; moving the whole body needs the longer gap
      const step = isPunch(type) && last && isPunch(last) ? fast : gap;
      if (specs.length) t += step;
      if (t > end - 0.6) break;
      specs.push({ index: specs.length, time: t, type });
      last = type;
    }
    if (t > end - 0.6) break;
  }
  return { specs, gap, start: first, end };
}

const seen = (lm, i) => !!lm?.[i] && (lm[i].visibility ?? 1) >= 0.5
  && lm[i].x > -0.02 && lm[i].x < 1.02 && lm[i].y > -0.02 && lm[i].y < 1.02;

export function createTouchGame(specs) {
  let home = null, next = 0, trail = [], legsAt = -Infinity;
  const active = [];

  // What is the player doing in this frame? Only the shoulders must be in the picture.
  function read(lm, aspect, t) {
    if (![11, 12].every((i) => seen(lm, i))) return null;
    const P = (i) => ({ x: lm[i].x * aspect, y: lm[i].y });
    const sx = (P(11).x + P(12).x) / 2, sy = (P(11).y + P(12).y) / 2;
    const hips = seen(lm, 23) && seen(lm, 24);
    const hx = hips ? (P(23).x + P(24).x) / 2 : sx, hy = hips ? (P(23).y + P(24).y) / 2 : null;
    // without hips, the shoulder width stands in for the length of the body
    const torso = Math.max(0.08, hips ? hy - sy : Math.abs(P(11).x - P(12).x) * 1.45);
    home ||= { x: hx, hip: hy, sh: sy, torso };
    home.hip ??= hy;
    const size = home.torso;
    const parts = {};
    for (const i of [...HANDS, 25, 26, ...FEET]) if (seen(lm, i)) parts[i] = P(i);
    // hands are measured from the shoulders (so walking is not a punch); depth grows towards the camera
    const rel = [15, 16].map((i, n) => parts[i] && { x: parts[i].x - sx, y: parts[i].y - sy, z: ((lm[11 + n].z ?? 0) - (lm[i].z ?? 0)) * aspect });
    trail.push({ t, rel, parts });
    while (trail.length && t - trail[0].t > 0.4) trail.shift();

    const dx = (hx - home.x) / size, rise = hips ? (home.hip - hy) / size : null, shRise = (home.sh - sy) / size;
    // learn the standing spot quickly while standing, slowly in the middle of a move
    const k = Math.abs(dx) < 0.15 && Math.abs(rise ?? 0) < 0.08 && Math.abs(shRise) < 0.1 ? 0.06 : 0.008;
    home.x += (hx - home.x) * k; home.sh += (sy - home.sh) * k; home.torso += (torso - home.torso) * k;
    if (hips) home.hip += (hy - home.hip) * k;

    // a punch: the hand is chest high or higher and has just moved, sideways or towards the camera
    const punching = (n) => {
      const w = rel[n];
      if (!w || w.y > 0.7 * size) return false;
      return trail.some(({ rel: f }) => f[n] && (Math.hypot(f[n].x - w.x, f[n].y - w.y) > 0.25 * size || w.z - f[n].z > 0.6 * size));
    };
    const punchL = punching(0), punchR = punching(1);

    // legs: a knee or foot lifted clearly higher than the other one
    const legs = !!(parts[25] && parts[26]) || !!(parts[27] && parts[28]);
    if (legs) legsAt = t;
    const lifted = (a, b) => [[25, 26], [27, 28]].some(([l, r]) => {
      const [one, other] = a ? [l, r] : [r, l];
      return parts[one] && parts[other] && parts[other].y - parts[one].y > (b ?? 0.2) * size;
    });

    // a clap: the two hands meet. Overlapping hands are often reported as barely visible.
    const faint = (i) => lm[i] && (lm[i].visibility ?? 1) >= 0.25;
    const clap = faint(15) && faint(16) && Math.hypot(P(15).x - P(16).x, P(15).y - P(16).y) < 0.34 * size
      && (P(15).y + P(16).y) / 2 < sy + size;

    return {
      punchL, punchR, punchBoth: punchL && punchR, clap,
      kickL: lifted(true), kickR: lifted(false),
      stepL: dx > 0.28, stepR: dx < -0.28,
      jump: shRise > 0.12 && (rise === null || rise > 0.1),
      duck: shRise < -0.25,
      up: [15, 16].every((i) => parts[i] && parts[i].y < sy - 0.25 * size),
      parts, size,
    };
  }

  // Is a hand or foot on the block as drawn, and did it move there (not just rest there)?
  function touching(type, doing, aspect) {
    const spots = LANE[type];
    if (!spots || type === 'up') return false;
    const ids = type.startsWith('kick') ? [...FEET, 25, 26] : HANDS;
    const on = (spot, p) => {
      const [fx, fy] = project(spot.x, HIT_DEPTH, spot.y);
      return Math.hypot(p.x - (1 - fx) * aspect, p.y - fy) < 0.12; // 1 - x: the picture is mirrored
    };
    const moved = (i) => trail.some((f) => f.parts[i] && Math.hypot(f.parts[i].x - doing.parts[i].x, f.parts[i].y - doing.parts[i].y) > 0.06);
    const by = (spot) => ids.some((i) => doing.parts[i] && on(spot, doing.parts[i]) && moved(i));
    return type === 'clap' ? false : spots.every(by);
  }

  function spawn(t) {
    while (next < specs.length && t >= specs[next].time - LEAD) {
      if (t > specs[next].time + WINDOW) return; // too late to show: expire() reports it
      // quick repeats: each block keeps to its own half of the gap, so one move cannot take the next one
      const q = specs[next], reach = (o) => (o && family(o.type) === family(q.type) ? Math.min(WINDOW, Math.abs(o.time - q.time) / 2 + 0.06) : WINDOW);
      active.push({ ...specs[next], early: reach(specs[next - 1]), late: reach(specs[next + 1]), armed: false, seen: false });
      next++;
    }
  }

  /** One camera frame at song time t. Returns the hits it produced. */
  function update(lm, aspect, t) {
    spawn(t);
    const doing = lm ? read(lm, aspect, t) : null;
    if (!doing) { trail = []; return []; }
    const hits = [];
    const used = {};
    for (let n = 0; n < active.length; n++) {
      const g = active[n];
      g.seen = true;
      // no legs in the picture: the kick turns into a punch on the same side, so nobody is punished
      if (g.type.startsWith('kick') && t - legsAt > 0.8) g.type = g.type === 'kickL' ? 'punchL' : 'punchR';
      const punch = g.type.startsWith('punch');
      // mirrored left and right are easy to mix up: either hand (or foot) will do for one-sided blocks
      const on = g.type === 'punchL' || g.type === 'punchR' ? doing.punchL || doing.punchR
        : g.type.startsWith('kick') ? doing.kickL || doing.kickR : doing[g.type];
      const touch = touching(g.type, doing, aspect);
      // a pose held since the block appeared does not count: it has to be made for this block
      if (!on) g.armed = true;
      const off = Math.abs(t - g.time), inTime = t - g.time >= -g.early && t - g.time <= g.late;
      const did = touch || (on && (punch || g.armed));
      if (!did || !inTime || used[family(g.type)]) continue;
      used[family(g.type)] = true;
      const grade = off <= 0.3 ? 'PERFECT!' : off <= 0.45 ? 'GREAT!' : 'GOOD!';
      const score = off <= 0.3 ? 1 : off <= 0.45 ? 0.8 : 0.6;
      hits.push({ index: g.index, type: g.type, grade, score, timing: score, hit: true, lost: false });
      active.splice(n--, 1);
    }
    return hits;
  }

  /** Blocks whose time has passed without the action. */
  function expire(t) {
    const missed = [];
    const miss = (g, lost) => ({ index: g.index, type: g.type, grade: 'MISS', score: 0, timing: 0, hit: false, lost });
    for (let n = 0; n < active.length; n++) {
      if (t <= active[n].time + WINDOW) continue;
      missed.push(miss(active[n], !active[n].seen));
      active.splice(n--, 1);
    }
    // never shown because the game was not running
    while (next < specs.length && t > specs[next].time + WINDOW) missed.push(miss(specs[next++], true));
    return missed;
  }

  return { update, expire, active: () => active, get left() { return specs.length - next + active.length; } };
}

/** Same shape as scoring.summarize, so the result screen and rewards work unchanged. */
export function summarizeTouch(events) {
  const mean = (list, k) => (list.length ? list.reduce((a, e) => a + e[k], 0) / list.length : 0);
  let combo = 0, maxCombo = 0;
  for (const e of events) { combo = e.hit ? combo + 1 : 0; maxCombo = Math.max(maxCombo, combo); }
  const done = events.filter((e) => !e.unplayed), hits = events.filter((e) => e.hit);
  const tracked = done.length ? done.filter((e) => !e.lost).length / done.length : 0;
  const played = events.length ? done.length / events.length : 0;
  const percent = Math.round(mean(events, 'score') * 100);
  const valid = tracked >= 0.6 && played >= 0.6;
  return { percent, valid, tracked, played, stars: valid ? starsFor(percent) : 0, combo, maxCombo,
    accuracy: events.length ? Math.round(hits.length / events.length * 100) : 0, timing: Math.round(mean(hits, 'timing') * 100),
    completion: 0, moves: events.length, points: Math.round(events.reduce((a, e) => a + e.score * 1000, 0)),
    perfect: valid && events.length >= 10 && events.every((e) => e.score >= 0.8) };
}
