// "AR sensor" coach: the same pose data as the 3D avatar, drawn as glowing bones.
// Screen-left is cyan and screen-right pink, matching the skeleton on the mirrored camera.
const CYAN = '#2ee6ff', PINK = '#ff4fa3', WHITE = '#eaf6ff';

export function mountNeon(host, { pose, span = 4.3 }) {
  const canvas = document.createElement('canvas');
  host.appendChild(canvas);
  const g = canvas.getContext('2d');
  let frame = 0, dead = false, poseFn = pose;

  function draw(p) {
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    const w = host.clientWidth, h = host.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const u = Math.min(h / 4.6, w / span);            // one torso length in pixels
    const cx = w / 2 + (p.sway || 0) * u * 0.18 + (p.moveX || 0) * u * 1.1; // walking across the floor
    const floor = h - u * 0.3;
    const hipY = floor - u * (1.45 - (p.crouch || 0) * 1.45 + (p.jump || 0) * 1.6);
    const shY = hipY - u;
    const hx = (p.hipX || 0) * u, head = (p.headX || 0) * u * 1.6; // exaggerated so it reads from far away
    const limb = ([x, y], side, deg, len) => [x + side * Math.sin(deg * Math.PI / 180) * len * u, y + Math.cos(deg * Math.PI / 180) * len * u];
    const thick = Math.max(8, u * 0.2);
    // stroke the current path as a neon tube: a wide faint halo, then the bright line
    const glow = (color, width = thick) => {
      g.strokeStyle = color;
      g.globalAlpha = 0.16; g.lineWidth = width * 2.4; g.stroke();
      g.globalAlpha = 0.3; g.lineWidth = width * 1.6; g.stroke();
      g.globalAlpha = 1; g.lineWidth = width; g.stroke();
    };
    const bone = (color, ...pts) => {
      g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); glow(color);
    };
    const dot = (color, [x, y], r = 0.09) => {
      g.beginPath(); g.arc(x, y, r * u, 0, Math.PI * 2);
      g.strokeStyle = color; g.globalAlpha = 0.35; g.lineWidth = u * 0.14; g.stroke();
      g.globalAlpha = 1; g.fillStyle = '#fff'; g.fill();
    };

    // floor ring
    g.lineCap = g.lineJoin = 'round';
    g.beginPath(); g.ellipse(w / 2, floor + u * 0.08, u * 1.9, u * 0.22, 0, 0, Math.PI * 2); glow(CYAN, 2);
    // the coach's shadow follows it around the floor and shrinks in a jump
    g.fillStyle = PINK; g.globalAlpha = 0.28; g.beginPath();
    g.ellipse(cx, floor + u * 0.08, u * 0.6 * Math.max(0.4, 1 - (p.jump || 0) * 1.6), u * 0.11, 0, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
    const shL = [cx - u * 0.36 + hx * 0.5, shY], shR = [cx + u * 0.36 + hx * 0.5, shY], hL = [cx - u * 0.22 + hx, hipY], hR = [cx + u * 0.22 + hx, hipY];
    bone(WHITE, shL, shR, hR, hL, shL);
    g.beginPath(); g.arc(cx + hx * 0.5 + head, shY - u * 0.46, u * 0.3, 0, Math.PI * 2); glow(WHITE);

    // the pose is the coach's own (mirrored): its right side appears on screen left
    for (const [color, s, sh, hip, ua, fa, th, shin] of [
      [CYAN, -1, shL, hL, p.uaR, p.faR, p.thR, p.shR],
      [PINK, 1, shR, hR, p.uaL, p.faL, p.thL, p.shL],
    ]) {
      const el = limb(sh, s, ua, 0.62), wr = limb(el, s, fa, 0.56);
      const knee = limb(hip, s, th, 0.75), ankle = limb(knee, s, shin, 0.72);
      knee[0] -= hx * 0.5; ankle[0] -= hx; // feet stay put while the hips swing
      bone(color, sh, el, wr); bone(color, hip, knee, ankle);
      for (const q of [sh, el, hip, knee, ankle]) dot(color, q);
      dot(color, wr, 0.21);                           // big "sensor" hands
    }
  }

  const tick = (now) => {
    if (dead) return;
    frame = requestAnimationFrame(tick);
    draw(poseFn(now / 1000));
  };
  frame = requestAnimationFrame(tick);
  return { setPoseFn(fn) { poseFn = fn; }, destroy() { dead = true; cancelAnimationFrame(frame); canvas.remove(); } };
}
