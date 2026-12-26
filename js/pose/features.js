// MediaPipe landmarks (raw, UNmirrored video) -> the pose features used by moves.js.
// Landmark 11 = the player's left shoulder; facing the camera it is on the image's right.
const VIS = 0.5;
const ok = (lm, ...i) => i.every((n) => lm[n] && (lm[n].visibility ?? 1) >= VIS
  && lm[n].x > -0.02 && lm[n].x < 1.02 && lm[n].y > -0.02 && lm[n].y < 1.02);

export function createExtractor() {
  let base = null, samples = []; // standing hip height / leg length, learned from upright frames
  let homeX = null, xs = [];     // where the player stands, so walking left and right can be measured
  const median = (k) => [...samples].map((s) => s[k]).sort((a, b) => a - b)[samples.length >> 1];

  // settling: the countdown, while the player may still be walking back to the dancing spot
  function extract(lm, aspect, settling = false) {
    if (!lm || !ok(lm, 11, 12, 23, 24)) return null;
    // normalised x and y have different scales: correct by the video aspect ratio first
    const P = (i) => ({ x: lm[i].x * aspect, y: lm[i].y });
    const mid = (a, b) => ({ x: (P(a).x + P(b).x) / 2, y: (P(a).y + P(b).y) / 2 });
    const sh = mid(11, 12), hip = mid(23, 24);
    const torso = Math.hypot(sh.x - hip.x, sh.y - hip.y);
    const shoulders = Math.hypot(P(11).x - P(12).x, P(11).y - P(12).y);
    if (torso < 0.05 || shoulders < 0.02) return null;

    // outward: +1 for the player's left limbs (image right), -1 for right limbs
    const angle = (a, b, outward) => ok(lm, a, b)
      ? Math.atan2((P(b).x - P(a).x) * outward, P(b).y - P(a).y) * 180 / Math.PI : null;

    const f = {
      uaL: angle(11, 13, 1), faL: angle(13, 15, 1), uaR: angle(12, 14, -1), faR: angle(14, 16, -1),
      thL: angle(23, 25, 1), shL: angle(25, 27, 1), thR: angle(24, 26, -1), shR: angle(26, 28, -1),
      hands: ok(lm, 15, 16) ? Math.hypot(P(15).x - P(16).x, P(15).y - P(16).y) / shoulders : null,
      crouch: null, jump: null, hipX: null, headX: null, moveX: null,
    };
    if (settling || xs.length < 20) {
      xs.push(hip.x); if (xs.length > 20) xs.shift();
      homeX = [...xs].sort((a, b) => a - b)[xs.length >> 1];
    }
    f.moveX = (hip.x - homeX) / torso; // + = towards the player's left (image right)
    if (Math.abs(f.moveX) < 0.2) homeX += (hip.x - homeX) * 0.01; // follow slow drift only
    if (ok(lm, 0)) f.headX = (P(0).x - sh.x) / torso;
    // hips against the feet, so walking sideways does not count as swinging them
    if (ok(lm, 27, 28)) f.hipX = (hip.x - mid(27, 28).x) / torso;

    if (ok(lm, 27, 28)) {
      const ankleY = (P(27).y + P(28).y) / 2;
      const legs = (ankleY - hip.y) / torso;
      const upright = Math.abs(f.thL ?? 90) < 15 && Math.abs(f.thR ?? 90) < 15;
      if (samples.length < 30) {
        // median of about one second, so a single odd frame cannot fix the baseline
        if (upright) { samples.push({ legs, hipY: hip.y, torso }); base = { legs: median('legs'), hipY: median('hipY'), torso: median('torso') }; }
      } else if (upright && Math.abs(legs - base.legs) < 0.12) {
        const k = 0.03; // follow slow drift (player walking closer / further)
        base = { legs: base.legs + (legs - base.legs) * k, hipY: base.hipY + (hip.y - base.hipY) * k,
          torso: base.torso + (torso - base.torso) * k };
      }
      if (base) {
        f.crouch = Math.max(0, (base.legs - legs) / base.legs);
        f.jump = Math.max(0, (base.hipY - hip.y) / base.torso);
      }
    }
    return f;
  }

  return { extract, reset() { base = null; samples = []; homeX = null; xs = []; }, get calibrated() { return !!base; } };
}

export function bodyCheck(lm) {
  if (!lm) return { upper: false, full: false, headroom: false };
  const upper = ok(lm, 11, 12, 13, 14, 15, 16, 23, 24);
  // room above the shoulders so raised hands stay in the picture
  const headroom = upper && (lm[11].y + lm[12].y) / 2 > 1.1 * ((lm[23].y + lm[24].y - lm[11].y - lm[12].y) / 2);
  return { upper, full: upper && ok(lm, 25, 26, 27, 28), headroom };
}
