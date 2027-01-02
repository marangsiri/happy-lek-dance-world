import { CHARACTERS } from './characters.js';
import * as camera from './pose/camera.js';
import { bodyCheck } from './pose/features.js';
import { PICKS, pickSong } from './music/picks.js';
import { parseVideoId, createBeat } from './music/player.js';
import { DIFFICULTY } from './dance/timeline.js';
import { state, save, levelFor } from './economy/store.js';
import { playScreen } from './screens/play.js';
import { resultScreen } from './screens/result.js';
import { podiumScreen } from './screens/podium.js';
import { roomScreen, leaveRoom } from './screens/room.js';
import * as sfx from './music/sfx.js';
import * as voice from './music/voice.js';
import * as playlog from './playlog.js';
import * as whoin from './whoin.js';
import * as account from './account.js';
import { createMatch, MAX_PLAYERS } from './economy/match.js';
import { $, el, button, partyLogo, dancerImg } from './ui.js';

const app = $('#app');
const session = { song: null, difficulty: 'easy', mode: 'dance', length: 30, upperOnly: false, noCam: false, result: null, names: ['', '', '', ''], count: 1, match: null,
  online: null, music: null, nick: '', invite: '', roomSetup: null, playedRound: 0 };
const CAMERA_SCREENS = ['calibrate', 'play'];
playlog.watch(() => ({
  name: session.online ? session.nick : session.match?.current?.name || session.names[0],
  doing: app.className === 'screen-play' ? `กำลังเล่น ${session.song?.name || ''}` : ['screen-result', 'screen-podium'].includes(app.className) ? 'ดูผลคะแนน' : 'กำลังเลือกเพลง',
}), whoin.show);
let cleanup = null;

export function go(name) {
  cleanup?.(); cleanup = null;
  if (!CAMERA_SCREENS.includes(name)) camera.stop();
  app.textContent = ''; app.className = `screen-${name}`;
  window.scrollTo(0, 0);
  // choosing a song (or going home) ends the match in progress
  if (name === 'home' || name === 'song') { session.match = null; leaveRoom(session); }
  if (name === 'calibrate' && !session.match && !session.online) session.match = createMatch(session.names.slice(0, session.count));
  cleanup = SCREENS[name]({ app, session, go }) || null;
  if (name !== 'play') app.append(el('p', { class: 'credit' }, 'เกมนี้ผลิตโดย คุณครูสิรินันทา สุนทรศิลป์'));
  playlog.now();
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

// Clickable areas on the cover picture, in its own pixels (1672 x 941).
const ART = { w: 1672, h: 941 };
const box = (x0, y0, x1, y1) => `left:${x0 / ART.w * 100}%;top:${y0 / ART.h * 100}%;width:${(x1 - x0) / ART.w * 100}%;height:${(y1 - y0) / ART.h * 100}%`;
const CARD_BOX = { star: box(252, 197, 532, 716), mint: box(547, 197, 829, 716), q: box(845, 197, 1125, 716), bass: box(1141, 197, 1421, 716) };

const SCREENS = {
  home({ app }) {
    let pick = state().character;
    const ids = Object.keys(CHARACTERS);
    const portrait = window.matchMedia('(orientation: portrait)');
    const info = el('p', { class: 'info', 'aria-live': 'polite' });
    const marks = [];
    const select = (id) => {
      pick = id;
      marks.forEach((m) => m.setAttribute('aria-pressed', String(m.dataset.id === id)));
      const c = CHARACTERS[id];
      info.textContent = `เลือก ${c.name} (${c.en}) แล้ว · ${c.desc}`;
    };
    const step = (d) => select(ids[(ids.indexOf(pick) + d + ids.length) % ids.length]);
    const random = () => { const rest = ids.filter((i) => i !== pick); select(rest[Math.floor(Math.random() * rest.length)]); };
    const confirm = () => { state().character = pick; save(); go('song'); };
    const hot = (label, style, onclick, cls = '', props = {}) => el('button', { type: 'button', class: `hot ${cls}`, style, onclick, 'aria-label': label, ...props });
    const gear = button('⚙', () => go('settings'), 'ghost gear', { 'aria-label': 'ตั้งค่า' });

    if (!portrait.matches) {
      for (const id of ids) marks.push(hot(CHARACTERS[id].name, CARD_BOX[id], () => select(id), 'pickbox', { 'data-id': id }));
      app.append(el('div', { class: 'cover' }, [
        el('img', { src: 'assets/backgrounds/character-select-ref.webp', alt: 'DANCE PARTY เลือกตัวละครของคุณ' }),
        ...marks,
        hot('ตัวก่อนหน้า', box(120, 345, 205, 480), () => step(-1)),
        hot('ตัวถัดไป', box(1470, 345, 1555, 480), () => step(1)),
        hot('ยืนยันตัวละคร', box(445, 784, 936, 910), confirm, 'glow'),
        hot('สุ่มเลือก', box(984, 810, 1237, 892), random),
      ]), info, gear);
    } else {
      for (const [id, c] of Object.entries(CHARACTERS)) {
        marks.push(el('button', { type: 'button', class: 'card', 'data-id': id, style: `--c:${c.color}`, onclick: () => select(id) }, [
          dancerImg(id), el('b', {}, [el('i', { 'aria-hidden': 'true' }, c.icon), c.name])]));
      }
      app.append(el('main', { class: 'char' }, [
        partyLogo('small'),
        el('h2', { class: 'ribbon' }, '★ เลือกตัวละครของคุณ ★'),
        el('div', { class: 'cards' }, marks),
        info,
        el('div', { class: 'row' }, [button('▶ ยืนยันตัวละคร', confirm, 'gold big'), button('🔀 สุ่มเลือก', random, 'blue')]),
      ]), mascots(), gear);
    }
    select(pick);
    const redraw = () => go('home');
    portrait.addEventListener('change', redraw);
    return () => portrait.removeEventListener('change', redraw);
  },

  song({ app }) {
    const msg = el('p', { class: 'error', role: 'alert' });
    const url = el('input', { type: 'url', placeholder: 'วางลิงก์ YouTube ที่นี่', 'aria-label': 'ลิงก์ YouTube' });
    const useYouTube = (videoId, saved) => {
      session.song = { type: 'youtube', videoId, bpm: saved?.bpm || 120, offset: saved?.offset || 0, key: `yt:${videoId}` };
      go('calibrate');
    };
    const words = el('input', { type: 'search', placeholder: 'พิมพ์ชื่อเพลงที่อยากเต้น', 'aria-label': 'ชื่อเพลง' });
    const search = () => {
      const q = words.value.trim();
      if (q) window.open(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`, '_blank', 'noopener');
    };
    words.addEventListener('keydown', (e) => { if (e.key === 'Enter') search(); });
    const chips = (items, current, set) => {
      const row = el('div', { class: 'row' });
      for (const [value, label] of items) row.append(button(label, (e) => {
        set(value);
        [...row.children].forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
      }, 'chip', { 'aria-pressed': String(value === current) }));
      return row;
    };
    const players = () => {
      const me = playlog.me();
      if (me) session.names[0] = me.name;
      // shown only once the script behind it knows how to keep accounts
      const sign = button(me ? `👤 ${me.name} · ดูประวัติของฉัน` : '👤 ตั้งรหัส / เข้าสู่ระบบ (จำคะแนนได้ทุกเครื่อง)', account.openAccount, me ? 'blue' : 'pink', me ? {} : { hidden: '' });
      if (!me) playlog.counts().then((c) => { if (c?.accounts) sign.hidden = false; });
      const fields = el('div', { class: 'names' });
      const draw = () => fields.replaceChildren(...Array.from({ length: session.count }, (_, i) => {
        const box = el('input', { type: 'text', maxlength: '14', placeholder: `ชื่อผู้เล่นคนที่ ${i + 1}`, 'aria-label': `ชื่อผู้เล่นคนที่ ${i + 1}`, autocomplete: 'off',
          oninput: (e) => { session.names[i] = e.target.value; } });
        box.value = session.names[i];
        if (!i) return box;
        // players 2-4 type their own PIN, so their turn counts for their own name
        const pinBtn = button(playlog.tokenFor(session.names[i]) ? '✅ มีรหัส' : '🔑 รหัส',
          () => account.openFriend(session.names[i], (n) => { session.names[i] = n; draw(); }), 'blue', { hidden: '' });
        playlog.counts().then((c) => { if (c?.accounts) pinBtn.hidden = false; });
        return el('div', { class: 'row' }, [box, pinBtn]);
      }));
      draw();
      return el('div', { class: 'panel players' }, [
        el('h2', {}, '👥 ลงชื่อผู้เล่น (ผลัดกันเต้น)'),
        sign,
        chips(Array.from({ length: MAX_PLAYERS }, (_, i) => [i + 1, `${i + 1} คน`]), session.count, (v) => { session.count = v; draw(); }),
        fields,
      ]);
    };
    const built = [['Sunny Steps', 112, 'mint', 'สบาย ๆ'], ['Neon Party', 124, 'star', 'กำลังสนุก'], ['Blue Groove', 118, 'q', 'เท่ โยกเพลิน'], ['Turbo Paws', 136, 'bass', 'เร็ว มันส์'],
      ['Fiesta Latina', 126, 'salsa', '💃 ลาตินสนุก', '#ff5a36'], ['Mambo Paws', 134, 'mambo', '🎺 ลาตินมันส์', '#12a594']];
    // listen before choosing: eight seconds of the built-in song
    let sample = null, sampleTimer = 0, sampleBtn = null;
    const hush = () => {
      clearTimeout(sampleTimer); sample?.destroy(); sample = null;
      if (sampleBtn) sampleBtn.textContent = '🔊 ฟังตัวอย่าง';
      sampleBtn = null;
    };
    const listen = (e, name, bpm) => {
      const btn = e.currentTarget, same = btn === sampleBtn;
      hush();
      if (same) return;
      sample = createBeat(bpm, name); sample.play(); sampleBtn = btn; btn.textContent = '⏹ หยุดเพลง';
      sampleTimer = setTimeout(hush, 8000);
    };
    const options = el('div', { class: 'panel' }, [
      chips(Object.entries(DIFFICULTY).map(([id, d], i) => [id, `${'★'.repeat(i + 1)} ${d.th}`]), session.difficulty, (v) => { session.difficulty = v; }),
      chips([30, 60, 90].map((n) => [n, `${n} วินาที`]), session.length, (v) => { session.length = v; }),
    ]);
    // how many have come to play; names are never shown here
    const visitors = el('p', { class: 'note', hidden: '' });
    playlog.counts().then((c) => { if (c) { visitors.textContent = `👥 วันนี้มีผู้เข้ามาเล่น ${c.today.people} คน · ทั้งหมด ${c.all.people} คน`; visitors.hidden = false; } });
    app.append(header('เลือกเพลง', 'home'), el('main', { class: 'songs' }, [
      visitors,
      playlog.on ? el('p', { class: 'note' }, '📝 เกมบันทึกชื่อเล่น เวลา และเพลงที่เล่นให้คุณครู ไม่บันทึกภาพหรือเสียง · คนที่เปิดเกมอยู่จะเห็นชื่อเล่นของกันและกัน (ใช้ชื่อเล่นเท่านั้น)') : null,
      button('🌐 เล่นออนไลน์คนละเครื่อง (สร้างห้อง / เข้าห้อง)', () => go('room'), 'blue big'),
      el('h2', { class: 'ribbon' }, '★ เลือกเกม แล้วแตะเพลง ★'),
      el('div', { class: 'modes' }, [['dance', '💃', 'เต้นตามโค้ช', 'ทำท่าตามหุ่นเส้นเรืองแสง'], ['touch', '🥊', 'AR ต่อยบล็อก', 'บล็อกพุ่งเข้าหา ต่อย เตะ ตบมือ ก้าว กระโดด ย่อ ตามจังหวะ']].map(([id, icon, name, note]) =>
        el('button', { type: 'button', class: 'mode', 'data-mode': id, 'aria-pressed': String(session.mode === id), onclick: (e) => {
          session.mode = id;
          for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
        } }, [el('b', {}, `${icon} ${name}`), el('span', {}, note)]))),
      players(),
      options,
      el('h2', { class: 'ribbon' }, '🔥 เพลงลาตินฮิต จาก YouTube'),
      el('div', { class: 'picks' }, PICKS.map((p) => el('button', { type: 'button', class: 'pick', onclick: () => {
        hush();
        session.song = pickSong(p, state().songs.find((s) => s.videoId === p.id)?.offset || 0);
        go('calibrate');
      } }, [el('img', { src: `https://i.ytimg.com/vi/${p.id}/mqdefault.jpg`, alt: '', loading: 'lazy' }), el('b', {}, p.name), el('span', {}, p.artist), el('em', {}, '▶ เต้น')]))),
      el('p', { class: 'note' }, 'เล่นผ่านเครื่องเล่นของ YouTube ต้องต่อเน็ต · อาจมีโฆษณาคั่น (กดข้าม แล้วกด “เริ่มเพลงใหม่”) · บางเพลงเจ้าของอาจปิดการฝังภายหลัง'),
      el('h2', { class: 'ribbon' }, '🎵 เพลงในตัวเกม'),
      el('div', { class: 'discs' }, built.map(([name, bpm, id, note, color]) => el('div', { class: 'song' }, [el('button', {
        type: 'button', class: 'disc', style: `--c:${color || CHARACTERS[id].color}`,
        onclick: () => { session.song = { type: 'beat', bpm, offset: 0, name, key: `beat:${name}` }; go('calibrate'); },
      }, [dancerImg(id), el('b', {}, name), el('span', {}, note), el('em', {}, '▶ เต้น')]),
      button('🔊 ฟังตัวอย่าง', (e) => listen(e, name, bpm), 'blue listen')]))),
      el('details', { class: 'panel' }, [
        el('summary', {}, '🎬 ใช้เพลงอื่นจาก YouTube (วางลิงก์เอง)'),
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
        el('p', { class: 'note' }, 'เกมฟังจังหวะจาก YouTube เองไม่ได้ ต้องเคาะจังหวะ (Tap BPM) ก่อนเริ่ม'),
      ]),
    ]), mascots());
    return hush;
  },

  // Never a dead end: once the camera is on the player may start at any time,
  // and without a camera they can still dance along with the coach.
  calibrate({ app }) {
    let dead = false, goodSince = 0, fullSince = 0, passed = false, off = null;
    const room = session.online;
    session.noCam = false;
    const stage = el('div', { class: 'camwrap' });
    const skel = el('canvas', { class: 'skel' });
    const status = el('p', { class: 'status', role: 'status' }, 'กดปุ่มเปิดกล้อง แล้วกด “อนุญาต”');
    const waiting = el('p', { class: 'status' });
    const next = button(room ? '✅ พร้อมแล้ว' : '▶ เริ่มเต้นเลย', () => {
      session.upperOnly = room ? room.state.setup.upper : !passed; // online: everyone dances the same moves
      if (!room) { go('play'); return; }
      // this tap is what lets the phone play sound when everyone is ready
      session.music?.destroy(); session.music = null;
      if (session.song.type === 'beat') { session.music = createBeat(session.song.bpm, session.song.name); session.music.unlock(); }
      sfx.unlock(); voice.unlock();
      next.disabled = true; room.ready();
      // the others have started: jump in now (unless being the last one ready already moved us)
      if (!dead && room.state.phase === 'playing') go('play');
    }, 'gold big', { hidden: '' });
    const skip = button('🚫 กล้องใช้ไม่ได้ ข้ามรอบนี้', () => { session.skippedRound = room.state.round; camera.stop(); room.skip(); go('room'); }, 'ghost', room ? {} : { hidden: '' });
    const noCam = button('🕺 เต้นตามโค้ช (ไม่ใช้กล้อง ไม่มีคะแนน)', () => { session.noCam = true; camera.stop(); go('play'); }, 'blue', session.mode === 'touch' || session.online ? { hidden: '' } : {});
    const open = button('📷 เปิดกล้อง', async () => {
      open.disabled = true; status.textContent = 'กำลังเปิดกล้องและโหลดระบบตรวจจับ… (ครั้งแรกอาจนานหน่อย)';
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('เบราว์เซอร์นี้เปิดกล้องไม่ได้ ให้เปิดลิงก์ใน Safari หรือ Chrome');
        camera.onLost(() => { if (!dead) { status.textContent = 'กล้องหยุดทำงาน กดเปิดใหม่'; next.hidden = true; next.disabled = false; open.hidden = false; open.disabled = false; } });
        const v = await camera.start();
        if (dead) return;
        stage.prepend(v); v.play().catch(() => {}); open.hidden = true; next.hidden = false;
        camera.onFrame((lm) => {
          if (state().settings.skeleton) camera.drawSkeleton(skel, lm);
          const c = bodyCheck(lm), now = performance.now();
          goodSince = c.upper ? goodSince || now : 0;
          fullSince = c.full && c.headroom ? fullSince || now : 0;
          // once passed, stay passed: walking up to tap the button leaves the frame
          passed ||= !!(fullSince && now - fullSince > 1200);
          const half = goodSince && now - goodSince > 1500;
          if (session.mode === 'touch') {
            status.textContent = passed ? '✅ เห็นเต็มตัวแล้ว กดเริ่มได้เลย'
              : half ? '🟡 เห็นครึ่งตัว เล่นได้เลย (ถอยจนเห็นเท้าจะได้เตะด้วย)'
              : lm ? '↔ ขยับให้เห็นไหล่สองข้าง' : '🔍 ยังไม่เห็นตัว ยืนหน้ากล้องในที่สว่าง';
            return;
          }
          status.textContent = passed ? '✅ เห็นเต็มตัวแล้ว กดเริ่มเต้นได้เลย'
            : half ? '🟡 เห็นครึ่งตัว เริ่มได้เลย (จะใช้ท่าแขน) หรือถอยออกให้เห็นเท้า'
            : lm ? '↔ ถอยออกอีกนิดจะให้คะแนนแม่นขึ้น' : '🔍 ยังไม่เห็นตัว ยืนหน้ากล้องในที่สว่าง';
        });
      } catch (err) {
        if (dead || err.message === 'cancelled') return;
        console.warn(err);
        status.textContent = err.name === 'NotAllowedError' ? 'ยังไม่ได้อนุญาตกล้อง เปิดสิทธิ์กล้องในเบราว์เซอร์แล้วลองใหม่'
          : err.name === 'NotFoundError' ? 'ไม่พบกล้องในเครื่องนี้' : `เปิดกล้องไม่สำเร็จ: ${err.message}`;
        open.disabled = false;
      }
    }, 'pink big');
    // later turns: permission was already given, so open straight away
    if (camera.isOn() || session.match?.turn > 0 || room?.state.round > 1) queueMicrotask(() => open.click());
    const many = session.match?.players.length > 1;
    app.append(header('เปิดกล้อง', room ? 'home' : 'song'), el('main', { class: 'calib' }, [
      stage,
      el('section', {}, [many ? el('h2', { class: 'ribbon' }, `🎤 ตาของ ${session.match.current.name} (${session.match.turn + 1}/${session.match.players.length})`) : null, status, open, next, noCam, skip,
        room ? waiting : null,
        room?.isHost ? button('เริ่มเลย ไม่ต้องรอ', () => { if (next.disabled) room.force(); else waiting.textContent = 'กด “พร้อมแล้ว” ของตัวเองก่อน'; }, 'blue') : null,
        el('ul', { class: 'note' }, [
          el('li', {}, 'วางเครื่องให้นิ่ง ถอยออกประมาณ 2–3 เมตร'),
          el('li', {}, '🔒 ภาพจากกล้องประมวลผลในเครื่องนี้ ไม่ถูกบันทึกหรือส่งออก'),
        ])]),
    ]));
    stage.append(dancerImg(state().character, 'waiting'), skel);
    if (room) {
      const watch = () => {
        if (dead) return;
        if (room.error) { go('room'); return; }
        const s = room.state;
        if (s.phase === 'playing' && next.disabled) { go('play'); return; }
        if (s.phase === 'playing') { waiting.textContent = 'เพื่อนเริ่มเต้นแล้ว! กดปุ่มเพื่อเข้าเต้นเลย'; next.textContent = '▶ เข้าเต้นเลย'; }
        else if (s.phase !== 'ready') { go('room'); return; }
        else waiting.textContent = s.players.filter((p) => !p.gone).map((p) => `${p.ready ? '✅' : '⏳'} ${p.name}`).join('   ');
      };
      off = room.on(watch); queueMicrotask(watch);
    }
    return () => { dead = true; off?.(); camera.onFrame(null); camera.onLost(null); };
  },

  play: (ctx) => playScreen(ctx, header),
  result: (ctx) => resultScreen(ctx, header),
  podium: (ctx) => podiumScreen(ctx, header),
  room: (ctx) => roomScreen(ctx, header),

  settings({ app }) {
    const s = state().settings;
    const out = el('b', {}, `${s.delay.toFixed(2)} วิ`);
    const delay = el('input', { type: 'range', min: '0', max: '0.4', step: '0.01', value: String(s.delay), oninput: (e) => { s.delay = Number(e.target.value); out.textContent = `${s.delay.toFixed(2)} วิ`; save(); } });
    const toggle = (key, label) => {
      const box = el('input', { type: 'checkbox', onchange: (e) => { s[key] = e.target.checked; save(); document.body.classList.toggle('reduce', s.reduceMotion); } });
      box.checked = s[key];
      return el('label', { class: 'toggle' }, [box, label]);
    };
    app.append(header('ตั้งค่า', 'home'), el('main', { class: 'menu' }, [
      el('label', { class: 'toggle col' }, ['ชดเชยดีเลย์กล้อง/ลำโพง ', out, delay]),
      el('p', { class: 'note' }, 'ถ้าเต้นตรงจังหวะแต่เกมบอกว่าช้า ให้เพิ่มค่านี้ (ลำโพงบลูทูธมักต้องเพิ่ม)'),
      toggle('skeleton', 'แสดงเส้นโครงกระดูกบนภาพกล้อง'),
      toggle('reduceMotion', 'ลดการเคลื่อนไหวและเอฟเฟกต์'),
      voice.supported ? toggle('voice', '📣 เสียงพูดเชียร์ตอนเต้น และประกาศชื่อผู้ชนะ') : null,
      button('⛶ เต็มจอ', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch?.(() => {}), 'blue'),
    ]));
  },
};

document.body.classList.toggle('reduce', state().settings.reduceMotion);
// signing in or out changes the name and the coins on the screen behind
account.onChange(() => {
  const name = playlog.me()?.name || '';
  if (name !== shownName) { shownName = name; session.names[0] = session.nick = name; playlog.now(); if (['screen-song', 'screen-home'].includes(app.className)) go(app.className.slice(7)); }
});
let shownName = playlog.me()?.name || '';
session.names[0] = session.nick = shownName;
go('home');
account.sync();
// an invite link (?room=12345) opens the join form with the code filled in
const invited = new URLSearchParams(location.search).get('room');
if (/^\d{5}$/.test(invited || '')) { session.invite = invited; go('room'); }
window.addEventListener('pagehide', () => leaveRoom(session));
