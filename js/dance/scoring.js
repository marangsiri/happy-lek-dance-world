// Pure functions only: no DOM, camera or storage (server-side reuse later).
import { NEUTRAL, LEG_FEATURES } from './moves.js';

export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

const SCALE = { crouch: 0.1, jump: 0.07, hands: 0.6, hipX: 0.1, headX: 0.09, moveX: 0.18 };
const LEG_DEG = { thL: 20, shL: 20, thR: 20, shR: 20 }; // legs move less than arms // one "error unit"; angles: 30 degrees
const TOL = 0.55;          // error units still counted as perfect
export const EARLY = 0.45; // timing window, seconds
export const LATE = 0.55;
const HOLD = 0.3;

function diff(k, a, b) {
  if (k in SCALE) {
    // wrist gap only matters up to "clearly apart"; extra height/depth is never punished
    if (k === 'hands') return b >= 2.5 ? Math.max(0, 2.5 - a) / SCALE.hands : Math.abs(a - b) / SCALE.hands;
    if (b !== 0) return Math.max(0, (b - a) * Math.sign(b)) / SCALE[k]; // going further is never punished
    return Math.abs(a - b) / SCALE[k];
  }
  let d = Math.abs(a - b) % 360;
  if (d > 180) d = 360 - d;
  return d / (LEG_DEG[k] || 30);
}

export function poseError(pose, target, use) {
  let sum = 0, worst = 0, n = 0;
  for (const k of use) {
    if (pose[k] == null) continue;
    const e = Math.min(diff(k, pose[k], target[k]), 4);
    // features the move does not change get less weight, so they cannot dilute it
    const w = diff(k, NEUTRAL[k], target[k]) > 0.8 ? 1 : 0.25;
    sum += e * w; n += w; worst = Math.max(worst, e * w);
  }
  return n ? 0.6 * (sum / n) + 0.4 * worst : Infinity;
}

// 1 = on target, 0 = no better than standing still.
export function accuracy(pose, target, use, main) {
  if (main) {
    // the move's defining body part decides; the rest only trims the result
    const rest = use.filter((k) => !main.includes(k));
    const core = accuracy(pose, target, main);
    return rest.length ? core * (0.7 + 0.3 * accuracy(pose, target, rest)) : core;
  }
  const e = poseError(pose, target, use);
  const idle = poseError(NEUTRAL, target, use);
  if (idle <= TOL + 0.2) return 0;
  return clamp(1 - Math.max(0, e - TOL) / (idle - TOL));
}

export function visibleFor(frame, use) {
  return !!frame.pose && use.every((k) => frame.pose[k] != null);
}

export const GRADES = [
  [0.9, ['PERFECT!', 'AMAZING!', 'FANTASTIC!']],
  [0.8, ['AWESOME!', 'EXCELLENT!', 'SUPER COOL!']],
  [0.68, ['GREAT!']],
  [0.5, ['GOOD!']],
  [0.3, ['KEEP GOING!']],
  [0, ['TRY AGAIN!']],
];
export function gradeWord(score, n = 0) {
  const row = GRADES.find((g) => score >= g[0]);
  return row[1][n % row[1].length];
}

/**
 * frames: [{t (song seconds at capture), pose|null}] sorted by t.
 * Returns ScoreEvent {moveIndex, accuracy, timing, completion, score, coverage, skipped, lost}
 */
export function scoreKey(frames, key, prevKey = null) {
  const win = frames.filter((f) => f.t >= key.time - EARLY && f.t <= key.time + LATE);
  const seen = win.filter((f) => visibleFor(f, key.use));
  const coverage = win.length ? seen.length / win.length : 0;
  const base = { moveIndex: key.index, coverage, accuracy: 0, timing: 0, completion: 0, score: 0, skipped: false, lost: false };

  if (win.length < 2 || coverage < 0.4) { // slow computers only see a few frames a second
    // excuse a short tracking dropout; leaving the frame counts as a miss
    let lastSeen = -Infinity;
    for (const f of frames) if (f.t < key.time - EARLY && visibleFor(f, key.use)) lastSeen = f.t;
    const excused = key.time - EARLY - lastSeen < 1.0;
    return { ...base, skipped: excused, lost: true };
  }

  const accs = seen.map((f) => accuracy(f.pose, key.pose, key.use, key.main));
  // robust peak: average of the best 3 frames, so one noisy frame cannot score
  const top = [...accs].sort((a, b) => b - a).slice(0, 3);
  const acc = top.reduce((a, b) => a + b, 0) / top.length;
  if (acc < 0.3) return { ...base, accuracy: acc, score: acc * 0.6 };

  const hit = seen.findIndex((f, i) => accs[i] >= acc * 0.85);
  const off = Math.abs(seen[Math.max(0, hit)].t - key.time);
  let timing = off <= 0.2 ? 1 : off <= 0.32 ? 0.75 : off <= 0.45 ? 0.45 : 0.15;

  // already frozen in this pose since the previous (different) beat: no timing credit
  if (prevKey && poseError(prevKey.pose, key.pose, key.use) > 1) {
    const around = frames.filter((f) => Math.abs(f.t - prevKey.time) < 0.15 && visibleFor(f, key.use));
    if (around.length && around.every((f) => accuracy(f.pose, key.pose, key.use, key.main) >= 0.7)) timing = 0;
  }

  // completion: how long the pose was actually held after first reaching it
  const t0 = seen[Math.max(0, hit)].t;
  const held = seen.filter((f) => f.t >= t0 && f.t <= t0 + HOLD);
  const needsHold = !key.use.includes('jump') && !key.use.includes('hands');
  const completion = !needsHold ? 1
    : held.length ? held.filter((f) => accuracy(f.pose, key.pose, key.use, key.main) >= acc * 0.7).length / held.length : 0;

  return { ...base, accuracy: acc, timing, completion, score: 0.6 * acc + 0.2 * timing + 0.2 * completion };
}

export const STAR_LIMITS = [40, 55, 70, 80, 90];
export const starsFor = (pct) => STAR_LIMITS.filter((v) => pct >= v).length;

export function summarize(events) {
  const counted = events.filter((e) => !e.skipped);
  const mean = (k) => counted.length ? counted.reduce((a, e) => a + e[k], 0) / counted.length : 0;
  let combo = 0, maxCombo = 0;
  for (const e of counted) { combo = e.score >= 0.6 ? combo + 1 : 0; maxCombo = Math.max(maxCombo, combo); }
  const done = events.filter((e) => !e.unplayed);
  const tracked = done.length ? done.filter((e) => !e.lost).length / done.length : 0;
  const played = events.length ? done.length / events.length : 0;
  const percent = Math.round(mean('score') * 100);
  const valid = tracked >= 0.6 && played >= 0.6;
  return { percent, valid, tracked, played, stars: valid ? starsFor(percent) : 0, combo, maxCombo,
    accuracy: Math.round(mean('accuracy') * 100), timing: Math.round(mean('timing') * 100),
    completion: Math.round(mean('completion') * 100), moves: events.length,
    points: Math.round(counted.reduce((a, e) => a + e.score * 1000, 0)),
    perfect: valid && counted.length >= 10 && counted.every((e) => e.score >= 0.85) };
}

export { LEG_FEATURES };
