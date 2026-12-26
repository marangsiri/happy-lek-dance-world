// Draws the AR targets over the mirrored camera. The canvas itself is NOT mirrored by CSS
// (labels must read normally), so x is flipped here.
import { LEAD, WINDOW } from '../dance/targets.js';
import * as camera from '../pose/camera.js';

const LOOK = { hand: { color: '#ff4fa3', icon: '✋', th: 'มือ' }, foot: { color: '#ffd23f', icon: '🦶', th: 'เท้า' }, hip: { color: '#2ee6ff', icon: '💃', th: 'เอว' }, beam: { color: '#7dffb0', icon: '⚡', th: 'ปัด!' } };

export function createTouchLayer(canvas) {
  const g = canvas.getContext('2d');
  let bursts = [];

  return {
    burst(e) { if (e.x != null) bursts.push({ ...e, at: performance.now() }); },
    draw(targets, lm, t) {
      const dpr = Math.min(devicePixelRatio || 1, 1.5), w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      const video = camera.element();
      if (!video?.videoWidth) return;
      const a = camera.aspect(), s = Math.min(w / video.videoWidth, h / video.videoHeight);
      const vw = video.videoWidth * s, vh = video.videoHeight * s; // same "contain" fit as the video
      const at = (x, y) => [(w - vw) / 2 + (1 - x / a) * vw, (h - vh) / 2 + y * vh];
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineCap = 'round';

      // glowing dots on the hands, hips and feet, so the player sees what does the touching
      if (lm) for (const [i, color] of [[15, LOOK.hand.color], [16, LOOK.hand.color], [23, LOOK.hip.color], [24, LOOK.hip.color], [27, LOOK.foot.color], [28, LOOK.foot.color]]) {
        if ((lm[i]?.visibility ?? 1) < 0.5) continue;
        const [x, y] = at(lm[i].x * a, lm[i].y);
        g.fillStyle = '#fff'; g.shadowColor = color; g.shadowBlur = 22; g.strokeStyle = color; g.lineWidth = 4;
        g.beginPath(); g.arc(x, y, Math.max(7, vh * 0.018), 0, Math.PI * 2); g.fill(); g.stroke();
      }

      for (const q of targets) {
        const look = LOOK[q.type], [x, y] = at(q.x, q.y), r = q.r * vh;
        const left = q.time - t, now = Math.abs(left) <= 0.28;
        if (q.type === 'beam') { // the light flies in from the side and arrives on the beat
          const edge = (w - vw) / 2 + (q.side > 0 ? 0 : vw), k = Math.max(0, Math.min(1, left / LEAD));
          const head = x + (edge - x) * k, tail = head + (edge - x) * 0.45;
          const beam = g.createLinearGradient(head, y, tail, y);
          beam.addColorStop(0, '#fff'); beam.addColorStop(0.3, look.color); beam.addColorStop(1, `${look.color}00`);
          g.strokeStyle = beam; g.shadowColor = look.color; g.shadowBlur = 30; g.lineWidth = r * 0.8;
          g.beginPath(); g.moveTo(head, y); g.lineTo(tail, y); g.stroke();
        }
        g.shadowColor = look.color; g.shadowBlur = now ? 36 : 18;
        g.fillStyle = now ? look.color : `${look.color}66`;
        g.beginPath(); g.arc(x, y, r * (now ? 1.08 : 1), 0, Math.PI * 2); g.fill();
        g.lineWidth = 5; g.strokeStyle = '#fff'; g.stroke();
        if (left > 0) { // the ring closes exactly on the beat
          g.lineWidth = 4; g.strokeStyle = look.color;
          g.beginPath(); g.arc(x, y, r * (1 + 1.4 * Math.min(1, left / LEAD)), 0, Math.PI * 2); g.stroke();
        }
        g.globalAlpha = left < -WINDOW / 2 ? 0.55 : 1;
        g.shadowBlur = 0; g.fillStyle = '#fff';
        g.font = `${Math.round(r * 0.9)}px system-ui`; g.fillText(look.icon, x, y - r * 0.14);
        g.font = `600 ${Math.max(13, Math.round(r * 0.36))}px Mitr,system-ui`;
        g.strokeStyle = 'rgba(10,10,60,.85)'; g.lineWidth = 4;
        g.strokeText(look.th, x, y + r * 0.6); g.fillText(look.th, x, y + r * 0.6);
        g.globalAlpha = 1;
      }

      const time = performance.now();
      bursts = bursts.filter((b) => time - b.at < 600);
      for (const b of bursts) {
        const k = (time - b.at) / 600, [x, y] = at(b.x, b.y);
        g.globalAlpha = 1 - k; g.shadowBlur = 0;
        if (b.hit) {
          g.fillStyle = LOOK[b.type].color;
          for (let i = 0; i < 12; i++) {
            const d = vh * 0.04 + k * vh * 0.16, ang = i * Math.PI / 6;
            g.font = `${Math.round(vh * 0.05)}px system-ui`;
            g.fillText(i % 2 ? '✨' : '⭐', x + Math.cos(ang) * d, y + Math.sin(ang) * d);
          }
        }
        g.font = `600 ${Math.round(vh * 0.07)}px Mitr,system-ui`;
        g.lineWidth = 6; g.strokeStyle = '#6a1050'; g.fillStyle = b.hit ? '#ffd23f' : '#cfe0ff';
        g.strokeText(b.grade, x, y - k * vh * 0.08); g.fillText(b.grade, x, y - k * vh * 0.08);
        g.globalAlpha = 1;
      }
      g.shadowBlur = 0;
    },
  };
}
