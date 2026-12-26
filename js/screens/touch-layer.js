// Draws the "AR beat" stage over the dimmed, mirrored camera: a neon road, rings that pulse with the
// music, blocks and floor tiles flying in, and gloves on the player's hands and feet.
// The canvas itself is NOT mirrored by CSS (words must read normally), so x is flipped here.
import { LEAD, LANE, HIT_DEPTH } from '../dance/targets.js';
import * as camera from '../pose/camera.js';

const CYAN = '#2ee6ff', PINK = '#ff4fa3', GOLD = '#ffd23f', GREEN = '#7dffb0';
const THEMES = [
  { sides: 3, colors: [PINK, CYAN, '#a06bff'] },
  { sides: 24, colors: [GOLD, '#fff3c4', '#ff9f2e'] },
  { sides: 8, colors: ['#a06bff', CYAN, PINK] },
];
// what each block looks like: lane across the road (-1 left .. 1 right), height, colour, icon, word
const at_ = (type, looks) => looks.map((look, i) => ({ ...LANE[type]?.[i], ...look }));
const LOOK = {
  punchL: at_('punchL', [{ color: CYAN, icon: '🤛', word: 'ต่อยซ้าย' }]),
  punchR: at_('punchR', [{ color: PINK, icon: '🤜', word: 'ต่อยขวา' }]),
  punchBoth: at_('punchBoth', [{ color: CYAN, icon: '🤛', word: 'ต่อย' }, { color: PINK, icon: '🤜', word: 'คู่!' }]),
  up: at_('up', [{ color: GOLD, icon: '🙌', word: 'ชูมือ' }, { color: GOLD, icon: '🙌', word: 'ชูมือ' }]),
  clap: at_('clap', [{ color: GREEN, icon: '👏', word: 'ตบมือ!' }]),
  kickL: at_('kickL', [{ color: CYAN, icon: '🦶', word: 'เตะซ้าย' }]),
  kickR: at_('kickR', [{ color: PINK, icon: '🦶', word: 'เตะขวา' }]),
  stepL: [{ x: -0.62, floor: true, color: CYAN, icon: '👣', word: '⬅ ก้าวซ้าย' }],
  stepR: [{ x: 0.62, floor: true, color: PINK, icon: '👣', word: 'ก้าวขวา ➡' }],
  jump: [{ x: 0, bar: 0.04, color: GREEN, word: '⬆ กระโดด!' }],
  duck: [{ x: 0, bar: 0.6, color: GOLD, word: '⬇ ย่อตัว!' }],
};
const WORDS = [[40, 'UNSTOPPABLE'], [20, 'AWESOME'], [10, 'EXCELLENT'], [3, 'NICE']];

export function createTouchLayer(canvas) {
  const g = canvas.getContext('2d');
  let bursts = [], combo = 0;

  return {
    burst(e) { combo = e.hit ? combo + 1 : 0; bursts.push({ ...e, at: performance.now() }); },
    draw(targets, lm, t, beat) {
      const dpr = Math.min(devicePixelRatio || 1, 1.5), w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      const cx = w / 2, horizon = h * 0.34;
      // depth 0 = at the player, 1 = far away
      const scale = (d) => 1 / (1 + 4 * d);
      const road = (x, d, up = 0) => [cx + x * w * 0.46 * scale(d), horizon + (h * 0.91 - horizon) * scale(d) - up * h * scale(d)];
      const poly = (pts) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); };
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineCap = g.lineJoin = 'round';

      // rings rushing outwards; the look changes every 16 beats
      const theme = THEMES[Math.floor(Math.max(0, beat) / 16) % THEMES.length];
      for (let i = 7; i >= 0; i--) {
        const d = ((i - (beat / 2 % 1)) / 8 + 1) % 1, s = scale(d), r = Math.max(w, h) * 0.75 * s;
        const color = theme.colors[((i + Math.floor(beat / 2)) % theme.colors.length + theme.colors.length) % theme.colors.length];
        g.strokeStyle = g.shadowColor = color; g.shadowBlur = 16; g.lineWidth = 2 + 5 * s; g.globalAlpha = 0.25 + 0.5 * (1 - d);
        poly(Array.from({ length: theme.sides }, (_, k) => {
          const a = -Math.PI / 2 + (k * Math.PI * 2) / theme.sides + (theme.sides === 8 ? Math.PI / 8 : 0);
          return [cx + Math.cos(a) * r, horizon + Math.sin(a) * r * 0.85];
        }));
        g.stroke();
      }
      g.globalAlpha = 1; g.shadowBlur = 0;

      // the road
      g.fillStyle = 'rgba(8,6,30,.6)';
      poly([road(-1, 1.6), road(1, 1.6), road(1, 0), road(-1, 0)]); g.fill();
      g.shadowColor = theme.colors[0]; g.shadowBlur = 12;
      for (const x of [-1, -0.5, 0, 0.5, 1]) {
        g.strokeStyle = Math.abs(x) === 1 ? theme.colors[0] : 'rgba(150,240,255,.5)'; g.lineWidth = Math.abs(x) === 1 ? 4 : 2;
        g.beginPath(); g.moveTo(...road(x, 1.6)); g.lineTo(...road(x, 0)); g.stroke();
      }

      // blocks, far ones first
      for (const q of [...targets].sort((a, b) => b.time - a.time)) {
        const left = q.time - t, d = Math.max(0, Math.min(1, left / LEAD)), now = Math.abs(left) <= 0.26;
        for (const look of LOOK[q.type]) {
          g.globalAlpha = left < 0 ? 0.45 : Math.min(1, (LEAD - left) * 3);
          g.shadowColor = look.color; g.shadowBlur = now ? 34 : 16; g.strokeStyle = '#fff'; g.lineWidth = 1 + 4 * scale(d);
          let at, size;
          if (look.floor) {
            g.fillStyle = look.color;
            poly([road(look.x - 0.3, d + 0.07), road(look.x + 0.3, d + 0.07), road(look.x + 0.3, d), road(look.x - 0.3, d)]); g.fill(); g.stroke();
            at = road(look.x, d, 0.06); size = w * 0.16 * scale(d);
          } else if (look.bar !== undefined) {
            const [x0, y0] = road(-1, d, look.bar), [x1] = road(1, d, look.bar), th = h * 0.09 * scale(d);
            g.fillStyle = `${look.color}cc`; g.fillRect(x0, y0 - th, x1 - x0, th); g.strokeRect(x0, y0 - th, x1 - x0, th);
            at = [cx, y0 - th / 2]; size = w * 0.2 * scale(d);
          } else {
            at = road(look.x, d, look.y); size = w * 0.19 * scale(d) * (now ? 1.1 : 1);
            const [x, y] = at, k = size * 0.22;
            g.fillStyle = `${look.color}88`; // side of the cube, towards the far end
            poly([[x - size / 2, y - size / 2], [x - size / 2 + (cx - x) * 0.12, y - size / 2 - k], [x + size / 2 + (cx - x) * 0.12, y - size / 2 - k], [x + size / 2, y - size / 2]]); g.fill();
            g.fillStyle = look.color; g.fillRect(x - size / 2, y - size / 2, size, size); g.strokeRect(x - size / 2, y - size / 2, size, size);
          }
          g.shadowBlur = 0; g.fillStyle = '#fff';
          if (look.icon) { g.font = `${Math.round(size * 0.55)}px system-ui`; g.fillText(look.icon, at[0], at[1] - size * 0.08); }
          g.font = `600 ${Math.max(11, Math.round(size * (look.bar === undefined ? 0.2 : 0.28)))}px Mitr,system-ui`;
          g.strokeStyle = 'rgba(10,10,60,.9)'; g.lineWidth = 4;
          const wy = look.bar === undefined ? at[1] + size * 0.34 : at[1];
          g.strokeText(look.word, at[0], wy); g.fillText(look.word, at[0], wy);
          g.globalAlpha = 1;
        }
      }
      // the hit line, flashing on the beat
      const flash = 1 - (beat - Math.floor(beat));
      g.strokeStyle = g.shadowColor = '#fff'; g.shadowBlur = 8 + 20 * flash; g.lineWidth = 2 + 3 * flash;
      g.beginPath(); g.moveTo(...road(-1, 0.02)); g.lineTo(...road(1, 0.02)); g.stroke();

      // gloves and shoes, so the player sees what does the hitting
      const video = camera.element();
      if (lm && video?.videoWidth) {
        const s = Math.min(w / video.videoWidth, h / video.videoHeight), vw = video.videoWidth * s, vh = video.videoHeight * s;
        for (const [i, color, icon] of [[15, CYAN, '🥊'], [16, PINK, '🥊'], [27, CYAN, '👟'], [28, PINK, '👟']]) {
          const p = lm[i];
          if (!p || (p.visibility ?? 1) < 0.5) continue;
          const x = (w - vw) / 2 + (1 - p.x) * vw, y = (h - vh) / 2 + p.y * vh, r = vh * (i < 20 ? 0.042 : 0.028);
          g.fillStyle = `${color}33`; g.strokeStyle = g.shadowColor = color; g.shadowBlur = 24; g.lineWidth = 4;
          g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.stroke();
          g.shadowBlur = 0; g.fillStyle = '#fff'; g.font = `${Math.round(r * 1.2)}px system-ui`; g.fillText(icon, x, y);
        }
      }

      // blocks shatter into sparks
      const time = performance.now();
      bursts = bursts.filter((b) => time - b.at < 650);
      for (const b of bursts) {
        const k = (time - b.at) / 650;
        g.globalAlpha = 1 - k; g.shadowBlur = 14;
        for (const look of LOOK[b.type]) {
          const [x, y] = road(look.x, HIT_DEPTH, look.floor ? 0.05 : look.bar ?? look.y);
          if (!b.hit) continue;
          g.fillStyle = g.shadowColor = look.color;
          for (let i = 0; i < 18; i++) {
            const a = i * 2.4, d = h * (0.05 + k * (0.16 + (i % 3) * 0.07)), q = h * 0.028 * (1 - k * 0.6);
            g.fillRect(x + Math.cos(a) * d - q / 2, y + Math.sin(a) * d - q / 2, q, q);
          }
        }
        if (b !== bursts[bursts.length - 1]) continue; // one word at a time
        g.font = `600 ${Math.round(h * 0.085)}px Mitr,system-ui`;
        g.lineWidth = 7; g.strokeStyle = '#3a0b4a'; g.fillStyle = b.hit ? GOLD : '#cfe0ff';
        const y = h * 0.24 - k * h * 0.04;
        g.strokeText(b.grade, cx, y); g.fillText(b.grade, cx, y);
      }
      g.globalAlpha = 1; g.shadowBlur = 0;

      if (combo >= 2) { // combo counter, top right
        const word = WORDS.find(([n]) => combo >= n)?.[1];
        g.textAlign = 'right'; g.fillStyle = '#fff'; g.strokeStyle = 'rgba(10,10,60,.9)'; g.lineWidth = 6;
        const big = Math.round(h * 0.12), x = w - w * 0.03;
        g.font = `600 ${big}px Mitr,system-ui`; g.strokeText(combo, x, h * 0.09); g.fillText(combo, x, h * 0.09);
        g.font = `600 ${Math.round(big * 0.28)}px Mitr,system-ui`; g.strokeText('COMBO', x, h * 0.17); g.fillText('COMBO', x, h * 0.17);
        if (word) { g.fillStyle = GOLD; g.font = `600 ${Math.round(big * 0.45)}px Mitr,system-ui`; g.strokeText(word, x, h * 0.24); g.fillText(word, x, h * 0.24); }
        g.textAlign = 'center';
      }
    },
  };
}
