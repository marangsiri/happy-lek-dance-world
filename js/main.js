import { CHARACTERS } from './avatar/avatar.js';
import * as camera from './pose/camera.js';
import { bodyCheck } from './pose/features.js';
import { parseVideoId } from './music/player.js';
import { DIFFICULTY } from './dance/timeline.js';
import { MOVES, NEUTRAL, mirrorPose, lerpPose } from './dance/moves.js';
import { state, save, levelFor, STAR_DC } from './economy/store.js';
import { playScreen } from './screens/play.js';
import { resultScreen } from './screens/result.js';
import { $, el, button, partyLogo, dancerImg } from './ui.js';

const app = $('#app');
const session = { song: null, difficulty: 'easy', length: 60, upperOnly: false, result: null };
const CAMERA_SCREENS = ['calibrate', 'play'];
let cleanup = null, current = '';

export function go(name) {
  cleanup?.(); cleanup = null; current = name;
  if (!CAMERA_SCREENS.includes(name)) camera.stop();
  app.textContent = ''; app.className = `screen-${name}`;
  window.scrollTo(0, 0);
  cleanup = SCREENS[name]({ app, session, go }) || null;
}

// idle show: the coach cycles through real moves
export function demoPose(s) {
  const moves = [MOVES[2], MOVES[4], MOVES[3], MOVES[5], MOVES[6]];
  const i = Math.floor(s / 1.6), k = Math.min(1, (s % 1.6) / 0.35);
  const at = (n) => mirrorPose(moves[((n % moves.length) + moves.length) % moves.length].keys[0]);
  return { ...lerpPose(at(i - 1), at(i), k), sway: Math.sin(s * 4) * 0.4 };
}

const header = (title, back) => el('header', { class: 'bar' }, [
  back ? button('‹ กลับ', () => go(back), 'ghost') : el('span'),
  el('h1', {}, title),
  wallet(),
]);

function wallet() {
  const d = state(), lv = levelFor(d.xp);
  return el('div', { class: 'wallet' }, [
    el('span', {}, `⭐ Lv.${lv.level}`),
    el('span', {}, [el('img', { src: 'assets/rewards/coin.webp', alt: '' }), `${d.dc.toLocaleString()} DC`]),
  ]);
}

const mascots = () => el('div', { class: 'mascots', 'aria-hidden': 'true' }, [
  el('img', { src: 'assets/mascots/happy.webp', alt: '', class: 'happy' }),
  el('img', { src: 'assets/mascots/lek.webp', alt: '', class: 'lek' }),
]);

const SCREENS = {
  splash({ app }) {
    app.append(el('div', { class: 'splash' }, [
      partyLogo(),
      el('p', {}, 'เกมเต้นหน้ากล้องกับน้องแฮปปี้และเล็ก'),
      button('▶ แตะเพื่อเริ่ม', () => go('menu'), 'gold big'),
    ]), mascots());
  },

  menu({ app }) {
    const d = state();
    app.append(header('เมนูหลัก'), el('main', { class: 'menu' }, [
      partyLogo('small'),
      button('▶ เล่นเลย', () => go('character'), 'pink big'),
      button('🧍 ตัวละครของฉัน', () => go('character'), 'blue'),
      button('⚙ ตั้งค่า', () => go('settings'), 'blue'),
      el('p', { class: 'note' }, `ตัวละครปัจจุบัน: ${CHARACTERS[d.character].name}`),
      el('p', { class: 'note' }, 'ยังอยู่ระหว่างการพัฒนา: เต้นคู่ แข่งออนไลน์ ร้านค้า ภารกิจ และอันดับ'),
    ]), mascots());
  },

  character({ app }) {
    let pick = state().character;
    const ids = Object.keys(CHARACTERS);
    const icons = { star: '♥', mint: '★', q: '🎧', bass: '⚡' };
    const info = el('p', { class: 'info', 'aria-live': 'polite' });
    const cards = el('div', { class: 'cards' });
    const select = (id) => {
      pick = id;
      [...cards.children].forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.id === id)));
      const c = CHARACTERS[id];
      info.textContent = `${c.name} (${c.en}) · ${c.theme} · ${c.desc}`;
    };
    for (const [id, c] of Object.entries(CHARACTERS)) {
      cards.append(el('button', { type: 'button', class: 'card', 'data-id': id, style: `--c:${c.color}`, onclick: () => select(id) }, [
        dancerImg(id), el('b', {}, [el('i', { 'aria-hidden': 'true' }, icons[id]), c.name]),
      ]));
    }
    const step = (d) => select(ids[(ids.indexOf(pick) + d + ids.length) % ids.length]);
    app.append(header('', 'menu'), el('main', { class: 'char' }, [
      partyLogo('small'),
      el('h2', { class: 'ribbon' }, '★ เลือกตัวละครของคุณ ★'),
      el('div', { class: 'picker' }, [
        button('‹', () => step(-1), 'arrow', { 'aria-label': 'ตัวก่อนหน้า' }),
        cards,
        button('›', () => step(1), 'arrow', { 'aria-label': 'ตัวถัดไป' }),
      ]),
      info,
      el('div', { class: 'row' }, [
        button('▶ ยืนยันตัวละคร', () => { state().character = pick; save(); go('mode'); }, 'gold big'),
        button('🔀 สุ่มเลือก', () => { const rest = ids.filter((i) => i !== pick); select(rest[Math.floor(Math.random() * rest.length)]); }, 'blue'),
      ]),
    ]), mascots());
    select(pick);
  },

  mode({ app }) {
    app.append(header('เลือกโหมดเกม', 'character'), el('main', { class: 'menu' }, [
      el('button', { class: 'mode', onclick: () => go('song') }, [el('b', {}, '🕺 Solo Dance'), el('span', {}, 'เต้นคนเดียวผ่านกล้อง เก็บดาวและ DC')]),
      el('p', { class: 'note' }, 'ยังอยู่ระหว่างการพัฒนา: Local Battle · Online Battle · Practice · Create Your Dance'),
    ]), mascots());
  },

  song({ app }) {
    const msg = el('p', { class: 'error', role: 'alert' });
    const url = el('input', { type: 'url', placeholder: 'วางลิงก์ YouTube ที่นี่', 'aria-label': 'ลิงก์ YouTube' });
    const useYouTube = (videoId, saved) => {
      session.song = { type: 'youtube', videoId, bpm: saved?.bpm || 120, offset: saved?.offset || 0, key: `yt:${videoId}` };
      go('difficulty');
    };
    const words = el('input', { type: 'search', placeholder: 'พิมพ์ชื่อเพลงที่อยากเต้น', 'aria-label': 'ชื่อเพลง' });
    const search = () => {
      const q = words.value.trim();
      if (q) window.open(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`, '_blank', 'noopener');
    };
    words.addEventListener('keydown', (e) => { if (e.key === 'Enter') search(); });
    const built = [['Sunny Steps', 96], ['Neon Party', 112], ['Turbo Paws', 128]];
    app.append(header('เลือกเพลง', 'mode'), el('main', { class: 'menu wide' }, [
      el('h2', {}, '🎵 จังหวะในตัวเกม (เล่นได้ทันที)'),
      el('div', { class: 'row' }, built.map(([name, bpm]) => button(`${name} · ${bpm} BPM`, () => {
        session.song = { type: 'beat', bpm, offset: 0, name, key: `beat:${name}` }; go('difficulty');
      }, 'pink'))),
      el('h2', {}, '▶ เพลงจาก YouTube'),
      words,
      button('🔍 ค้นหาใน YouTube (เปิดแท็บใหม่)', search, 'blue'),
      el('p', { class: 'note' }, 'เลือกเพลง กดแชร์ → คัดลอกลิงก์ แล้วกลับมาวางช่องด้านล่าง'),
      url,
      button('ใช้ลิงก์นี้', () => {
        const id = parseVideoId(url.value);
        if (!id) { msg.textContent = 'ลิงก์นี้ไม่ใช่วิดีโอ YouTube'; return; }
        useYouTube(id, state().songs.find((s) => s.videoId === id));
      }, 'gold'),
      msg,
      state().songs.length ? el('div', { class: 'history' }, [el('h2', {}, '🕘 เพลงที่เคยเล่น'),
        ...state().songs.map((s) => button(s.title || s.videoId, () => useYouTube(s.videoId, s), 'ghost'))]) : null,
      el('p', { class: 'note' }, 'เกมฟังจังหวะจาก YouTube เองไม่ได้ ต้องเคาะจังหวะ (Tap BPM) ก่อนเริ่ม ท่าเต้นมาจากคลังท่าของเกม'),
    ]));
  },

  difficulty({ app }) {
    const note = { easy: 'ท่าแขนง่าย ๆ ทีละท่า', normal: 'เพิ่มก้าวเท้าและย่อตัว', hard: 'เร็วขึ้น มีกระโดด แตะขา และคลื่นแขน' };
    const lengths = el('div', { class: 'row' });
    for (const n of [30, 60, 90]) lengths.append(button(`${n} วินาที`, () => {
      session.length = n;
      [...lengths.children].forEach((b) => b.setAttribute('aria-pressed', String(b.textContent.startsWith(String(n)))));
    }, 'ghost', { 'aria-pressed': String(n === session.length) }));
    app.append(header('เลือกความยาก', 'song'), el('main', { class: 'menu' }, [
      el('h2', {}, 'ความยาวรอบเต้น'), lengths,
      ...Object.entries(DIFFICULTY).map(([id, d], i) => el('button', { class: `mode d${i}`, onclick: () => { session.difficulty = id; go('calibrate'); } }, [
        el('b', {}, `${'★'.repeat(i + 1)} ${d.th}`), el('span', {}, note[id])])),
      el('p', { class: 'note' }, `รางวัล 1–5 ดาว: ${STAR_DC.slice(1).join(' / ')} DC`),
    ]));
  },

  calibrate({ app }) {
    let dead = false, goodSince = 0, fullSince = 0, passed = false, passedHalf = false;
    const stage = el('div', { class: 'camwrap' });
    const skel = el('canvas', { class: 'skel' });
    const status = el('p', { class: 'status', role: 'status' }, 'กดปุ่มเพื่อเปิดกล้อง');
    const next = button('พร้อมแล้ว ไปต่อ ▶', () => { session.upperOnly = false; go('play'); }, 'gold big', { disabled: '' });
    const upper = button('เต้นแบบครึ่งตัว (เห็นถึงสะโพก)', () => { session.upperOnly = true; go('play'); }, 'blue', { hidden: '' });
    const open = button('📷 เปิดกล้อง', async () => {
      open.disabled = true; status.textContent = 'กำลังเปิดกล้องและโหลดระบบตรวจจับ… (ครั้งแรกอาจนานหน่อย)';
      try {
        camera.onLost(() => { if (!dead) { status.textContent = 'กล้องหยุดทำงาน กดเปิดใหม่'; open.hidden = false; open.disabled = false; } });
        const v = await camera.start();
        if (dead) return;
        stage.prepend(v); v.play().catch(() => {}); open.hidden = true;
        camera.onFrame((lm) => {
          if (state().settings.skeleton) camera.drawSkeleton(skel, lm);
          const c = bodyCheck(lm), now = performance.now();
          goodSince = c.upper ? goodSince || now : 0;
          fullSince = c.full && c.headroom ? fullSince || now : 0;
          const full = fullSince && now - fullSince > 1200, half = goodSince && now - goodSince > 1500;
          // once passed, stay passed: walking up to tap the button leaves the frame
          passed ||= !!full; passedHalf ||= !!half;
          next.disabled = !passed; upper.hidden = !passedHalf || passed;
          status.textContent = passed ? '✅ ผ่านแล้ว! กดปุ่ม แล้วถอยกลับไปที่จุดเต้น'
            : c.full && !c.headroom ? '⬇ เหลือที่เหนือหัวอีกนิด เอียงกล้องขึ้นหรือถอยออก' : half ? '🟡 เห็นครึ่งตัว ถอยออกอีกนิดให้เห็นเท้า หรือเลือกแบบครึ่งตัว'
            : lm ? '↔ ให้เห็นหัว แขน และสะโพกครบ' : '🔍 ยังไม่พบคน ยืนหน้ากล้องในที่สว่าง';
        });
      } catch (err) {
        if (dead || err.message === 'cancelled') return;
        console.warn(err);
        status.textContent = err.name === 'NotAllowedError' ? 'ยังไม่ได้อนุญาตกล้อง เปิดสิทธิ์กล้องในเบราว์เซอร์แล้วลองใหม่'
          : err.name === 'NotFoundError' ? 'ไม่พบกล้องในเครื่องนี้' : `เปิดกล้องหรือโหลดระบบไม่สำเร็จ: ${err.message}`;
        open.disabled = false;
      }
    }, 'pink big');
    if (camera.isOn()) queueMicrotask(() => open.click());
    app.append(header('ตรวจกล้อง', 'difficulty'), el('main', { class: 'calib' }, [
      stage,
      el('section', {}, [status, open, next, upper,
        el('ul', { class: 'note' }, [
          el('li', {}, 'วางเครื่องให้นิ่ง สูงระดับเอว ถอยออกประมาณ 2–3 เมตร'),
          el('li', {}, 'เคลียร์พื้นที่รอบตัวก่อนเต้น'),
          el('li', {}, '🔒 ภาพจากกล้องประมวลผลในเครื่องนี้ ไม่ถูกบันทึกหรือส่งออกไปไหน'),
        ])]),
    ]));
    stage.append(skel);
    return () => { dead = true; camera.onFrame(null); camera.onLost(null); };
  },

  play: (ctx) => playScreen(ctx, header),
  result: (ctx) => resultScreen(ctx, header),

  settings({ app }) {
    const s = state().settings;
    const out = el('b', {}, `${s.delay.toFixed(2)} วิ`);
    const delay = el('input', { type: 'range', min: '0', max: '0.4', step: '0.01', value: String(s.delay), oninput: (e) => { s.delay = Number(e.target.value); out.textContent = `${s.delay.toFixed(2)} วิ`; save(); } });
    const toggle = (key, label) => {
      const box = el('input', { type: 'checkbox', onchange: (e) => { s[key] = e.target.checked; save(); document.body.classList.toggle('reduce', s.reduceMotion); } });
      box.checked = s[key];
      return el('label', { class: 'toggle' }, [box, label]);
    };
    app.append(header('ตั้งค่า', 'menu'), el('main', { class: 'menu' }, [
      el('label', { class: 'toggle col' }, ['ชดเชยดีเลย์กล้อง/ลำโพง ', out, delay]),
      el('p', { class: 'note' }, 'ถ้าเต้นตรงจังหวะแต่เกมบอกว่าช้า ให้เพิ่มค่านี้ (ลำโพงบลูทูธมักต้องเพิ่ม)'),
      toggle('skeleton', 'แสดงเส้นโครงกระดูกบนภาพกล้อง'),
      toggle('reduceMotion', 'ลดการเคลื่อนไหวและเอฟเฟกต์'),
      button('⛶ เต็มจอ', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch?.(() => {}), 'blue'),
    ]));
  },
};

export { NEUTRAL };
document.body.classList.toggle('reduce', state().settings.reduceMotion);
go('splash');
