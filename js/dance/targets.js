// "AR beat" mode: blocks and floor tiles fly towards the player down a neon road, one action per beat:
// punch a block, step left or right, jump, duck, or throw both hands up.
// Pure logic, no DOM. Coordinates are the RAW (unmirrored) video, x multiplied by the video aspect so
// that one unit is the same length on both axes. side +1 = the player's left (image right).
import { rng } from './timeline.js';
import { starsFor } from './scoring.js';

export const LEAD = 1.8;     // seconds a block takes to fly in
export const WINDOW = 0.45;  // an action this close to the beat counts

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
];
const isPunch = (type) => type.startsWith('punch');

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
  let home = null, next = 0, trail = [];
  const active = [];

  // What is the player doing in this frame?
  function read(lm, aspect, t) {
    if (![11, 12, 23, 24].every((i) => seen(lm, i))) return null;
    const P = (i) => ({ x: lm[i].x * aspect, y: lm[i].y });
    const sx = (P(11).x + P(12).x) / 2, sy = (P(11).y + P(12).y) / 2;
    const hx = (P(23).x + P(24).x) / 2, hy = (P(23).y + P(24).y) / 2;
    const torso = Math.max(0.08, hy - sy);
    const wrist = [15, 16].map((i) => (seen(lm, i) ? P(i) : null));
    trail.push({ t, wrist: wrist.map((w) => w && { x: w.x - sx, y: w.y - sy }) });
    while (trail.length && t - trail[0].t > 0.35) trail.shift();
    home ||= { x: hx, hip: hy, sh: sy, torso };
    const dx = (hx - home.x) / home.torso, rise = (home.hip - hy) / home.torso, shRise = (home.sh - sy) / home.torso;
    // learn the standing spot quickly while standing, hardly at all in the middle of a move
    const k = Math.abs(dx) < 0.15 && Math.abs(rise) < 0.08 && Math.abs(shRise) < 0.1 ? 0.06 : 0.003;
    home.x += (hx - home.x) * k; home.hip += (hy - home.hip) * k; home.sh += (sy - home.sh) * k; home.torso += (torso - home.torso) * k;

    // a punch: the hand is at chest height or higher and has just moved
    const punching = (n) => {
      const w = wrist[n];
      if (!w || w.y > sy + 0.55 * torso) return false;
      const rx = w.x - sx, ry = w.y - sy;
      return trail.some((f) => f.wrist[n] && Math.hypot(f.wrist[n].x - rx, f.wrist[n].y - ry) > 0.3 * torso);
    };
    const punchL = punching(0), punchR = punching(1);
    return {
      punchL, punchR, punchBoth: punchL && punchR,
      stepL: dx > 0.28, stepR: dx < -0.28,
      jump: rise > 0.13 && shRise > 0.1,
      duck: shRise < -0.25,
      up: wrist.every((w) => w && w.y < sy - 0.35 * torso),
    };
  }

  function spawn(t) {
    while (next < specs.length && t >= specs[next].time - LEAD) {
      if (t > specs[next].time + WINDOW) return; // too late to show: expire() reports it
      active.push({ ...specs[next++], armed: false, seen: false });
    }
  }

  /** One camera frame at song time t. Returns the hits it produced. */
  function update(lm, aspect, t) {
    spawn(t);
    const doing = lm ? read(lm, aspect, t) : null;
    if (!doing) { trail = []; return []; }
    const hits = [];
    let used = {};
    for (let n = 0; n < active.length; n++) {
      const g = active[n];
      g.seen = true;
      const on = doing[g.type];
      // a pose held since the block appeared does not count: it has to be made for this block
      if (!on) g.armed = true;
      const off = Math.abs(t - g.time);
      if (!on || off > WINDOW || used[g.type] || (!isPunch(g.type) && !g.armed)) continue;
      used[g.type] = true;
      const grade = off <= 0.26 ? 'PERFECT!' : off <= 0.36 ? 'GREAT!' : 'GOOD!';
      const score = off <= 0.26 ? 1 : off <= 0.36 ? 0.8 : 0.6;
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
