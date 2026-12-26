// "AR touch" mode: targets appear around the player and are hit with a hand, foot or hip on the beat.
// Pure logic, no DOM. Coordinates are the RAW (unmirrored) video, x multiplied by the video aspect so
// that one unit is the same length on both axes (y runs 0..1). The screen layer does the mirroring.
import { rng } from './timeline.js';
import { starsFor } from './scoring.js';

export const LEAD = 1.3;     // seconds a target is visible before its beat
export const WINDOW = 0.5;   // a touch this close to the beat counts

export const PACE = {
  easy:   { beats: 2, minGap: 0.85 },
  normal: { beats: 2, minGap: 0.85 },
  hard:   { beats: 1, minGap: 0.45 },
};

// wrist/index, ankle/toe, hip: any point of a group may touch
export const LIMBS = { hand: [[15, 19], [16, 20]], foot: [[27, 31], [28, 32]], hip: [[23], [24]],
  beam: [[15, 19], [16, 20], [27, 31], [28, 32]] }; // a light flying in from the side: swipe it with a hand or foot

// offsets in torso lengths from the body centre; side +1 = the player's left (image right)
const SPOTS = {
  hand: [{ dx: 1.15, from: 'shoulder', dy: -0.65 }, { dx: 1.45, from: 'shoulder', dy: 0.15 }, { dx: 0.5, from: 'shoulder', dy: -1.15 }],
  foot: [{ dx: 0.95, from: 'floor', dy: -0.12 }, { dx: 0.8, from: 'floor', dy: -0.55 }],
  hip:  [{ dx: 0.72, from: 'hip', dy: 0 }],
  beam: [{ dx: 1.2, from: 'shoulder', dy: -0.2 }, { dx: 1.3, from: 'shoulder', dy: 0.55 }, { dx: 0.95, from: 'floor', dy: -0.4 }],
};
const RADIUS = { hand: 0.34, foot: 0.4, hip: 0.3, beam: 0.42 }; // torso lengths

export function buildTargets(cfg) {
  const p = PACE[cfg.difficulty], beat = 60 / cfg.bpm;
  let every = p.beats;
  while (every * beat < p.minGap) every *= 2;
  const gap = every * beat;
  const rand = rng(cfg.seed);
  const first = cfg.offset + Math.ceil(7 / beat) * beat;
  const end = Math.min(first + cfg.length, cfg.hardEnd ?? Infinity);
  const specs = [];
  let side = 1, last = 'hand';
  for (let i = 0; first + i * gap <= end - 0.6; i++) {
    const roll = rand();
    // never two feet or hips in a row: they need time to move back
    const type = last === 'foot' || last === 'hip' ? 'hand' : roll < 0.4 ? 'hand' : roll < 0.65 ? 'beam' : roll < 0.83 ? 'foot' : 'hip';
    side = rand() < 0.7 ? -side : side;
    specs.push({ index: i, time: first + i * gap, type, side, spot: Math.floor(rand() * SPOTS[type].length) });
    last = type;
  }
  return { specs, gap, start: first, end };
}

const seen = (lm, i) => !!lm?.[i] && (lm[i].visibility ?? 1) >= 0.5
  && lm[i].x > -0.02 && lm[i].x < 1.02 && lm[i].y > -0.02 && lm[i].y < 1.02;

// distance from point c to the segment a-b, so a fast swipe between two frames still counts
function segDist(a, b, c) {
  const dx = b.x - a.x, dy = b.y - a.y, len = dx * dx + dy * dy;
  const k = len ? Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.y - a.y) * dy) / len)) : 0;
  return Math.hypot(a.x + dx * k - c.x, a.y + dy * k - c.y);
}

export function createTouchGame(specs) {
  let body = null, feetAt = -Infinity, next = 0, prev = {}, aspect = 4 / 3;
  const active = [];

  function follow(lm, t) {
    if (!seen(lm, 11) || !seen(lm, 12)) return;
    const P = (i) => ({ x: lm[i].x * aspect, y: lm[i].y });
    const sx = (P(11).x + P(12).x) / 2, sy = (P(11).y + P(12).y) / 2;
    const hips = seen(lm, 23) && seen(lm, 24);
    const hy = hips ? (P(23).y + P(24).y) / 2 : sy + 1.5 * Math.hypot(P(11).x - P(12).x, P(11).y - P(12).y);
    const torso = Math.max(0.08, hy - sy);
    const ankles = [27, 28].filter((i) => seen(lm, i)).map((i) => P(i).y);
    if (ankles.length === 2) feetAt = t;
    const floor = ankles.length === 2 ? Math.max(...ankles) : body?.floor ?? Math.min(0.97, hy + 1.5 * torso);
    const now = { x: sx, shoulder: sy, hip: hy, torso, floor, hips };
    if (!body) { body = now; return; }
    for (const k of ['x', 'shoulder', 'hip', 'torso']) body[k] += (now[k] - body[k]) * 0.25;
    body.floor += (now.floor - body.floor) * 0.08; // slow: lifting one foot must not move the floor
    body.hips = hips;
  }

  const hasFeet = (t) => t - feetAt < 1;

  function place(spec, t) {
    let { type, spot } = spec;
    if (type === 'beam' && spot === 2 && !hasFeet(t)) spot = 1;
    if ((type === 'foot' && !hasFeet(t)) || (type === 'hip' && !body.hips)) { type = 'hand'; spot = spec.spot % SPOTS.hand.length; }
    const s = SPOTS[type][spot], r = Math.max(0.045, RADIUS[type] * body.torso);
    const clamp = (v, hi) => Math.max(r, Math.min(hi - r, v));
    const y = clamp(body[s.from] + s.dy * body.torso, 1);
    let x = clamp(body.x + spec.side * s.dx * body.torso, aspect);
    // two targets on screen must not sit on top of each other: use the other side instead
    if (active.some((o) => Math.hypot(o.x - x, o.y - y) < o.r + r)) x = clamp(body.x - spec.side * s.dx * body.torso, aspect);
    return { ...spec, type, r, x, y, armed: {} };
  }

  function spawn(t) {
    while (next < specs.length && t >= specs[next].time - LEAD) {
      if (!body) return;
      if (t <= specs[next].time + WINDOW) active.push(place(specs[next], t));
      else return; // too late to show: expire() reports it
      next++;
    }
  }

  /** One camera frame at song time t. Returns the touches it produced. */
  function update(lm, videoAspect, t) {
    aspect = videoAspect;
    if (!lm) { prev = {}; return []; }
    follow(lm, t);
    spawn(t);
    const at = (i) => (seen(lm, i) ? { x: lm[i].x * aspect, y: lm[i].y } : null);
    const hits = [];
    for (let n = 0; n < active.length; n++) {
      const g = active[n];
      let touched = false;
      LIMBS[g.type].forEach((group, limb) => {
        const pts = group.map((i) => [i, at(i)]).filter(([, p]) => p);
        if (!pts.length) return;
        const inside = pts.some(([, p]) => Math.hypot(p.x - g.x, p.y - g.y) <= g.r);
        // a limb that was already resting there when the target appeared must leave first
        if (!(limb in g.armed)) g.armed[limb] = !inside;
        const ready = g.armed[limb]; // leaving a resting spot must not count as a swipe
        if (!inside) g.armed[limb] = true;
        const crossed = pts.some(([i, p]) => prev[i] && segDist(prev[i], p, g) <= g.r);
        // a beam has to be swiped: the limb must be moving, not waiting for it
        const moving = g.type !== 'beam' || pts.some(([i, p]) => prev[i] && Math.hypot(p.x - prev[i].x, p.y - prev[i].y) > g.r * 0.12);
        if (ready && moving && (inside || crossed)) touched = true;
      });
      const off = Math.abs(t - g.time);
      if (!touched || off > WINDOW) continue;
      const grade = off <= 0.22 ? 'PERFECT!' : off <= 0.36 ? 'GREAT!' : 'GOOD!';
      const score = off <= 0.22 ? 1 : off <= 0.36 ? 0.8 : 0.6;
      hits.push({ index: g.index, type: g.type, x: g.x, y: g.y, grade, score, timing: score, hit: true, lost: false });
      active.splice(n--, 1);
    }
    prev = {};
    for (const i of [15, 16, 19, 20, 23, 24, 27, 28, 31, 32]) { const p = at(i); if (p) prev[i] = p; }
    return hits;
  }

  /** Targets whose time has passed without a touch. */
  function expire(t) {
    const missed = [];
    const miss = (g, lost) => ({ index: g.index, type: g.type, x: g.x, y: g.y, grade: 'MISS', score: 0, timing: 0, hit: false, lost });
    for (let n = 0; n < active.length; n++) {
      if (t <= active[n].time + WINDOW) continue;
      missed.push(miss(active[n], false));
      active.splice(n--, 1);
    }
    // never shown because the camera could not see the player
    while (next < specs.length && t > specs[next].time + WINDOW) missed.push(miss(specs[next++], true));
    return missed;
  }

  return { update, expire, active: () => active, feet: hasFeet, get left() { return specs.length - next + active.length; } };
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
