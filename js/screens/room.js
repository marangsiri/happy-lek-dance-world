// The online room screen: create/join, waiting room, waiting for friends, and the announcement.
import { el, button, dancerImg } from '../ui.js';
import { CHARACTERS } from '../characters.js';
import { state } from '../economy/store.js';
import { ranking } from '../economy/match.js';
import { createRoom, SONGS, MAX_DEVICES } from '../online/room.js';
import { hostTransport, joinTransport } from '../online/peer.js';
import { DIFFICULTY } from '../dance/timeline.js';
import { PICKS, pickSong } from '../music/picks.js';
import { showPodium } from './podium.js';
import { qrDataUrl } from '../online/qr.js';

export function leaveRoom(session) {
  session.music?.destroy(); session.music = null;
  session.online?.leave(); session.online = null;
  session.skippedRound = 0; session.playedRound = 0; // round numbers start again in the next room
}

export function roomScreen({ app, session, go }, header) {
  let dead = false, off = null, stopPodium = null, shown = '';
  const body = el('main', { class: 'menu room' });
  app.append(header(session.online ? `ห้อง ${session.online.code}` : 'ห้องเล่นออนไลน์', 'song'), body);

  // replaceChildren would print a null as the word "null"
  const show = (...nodes) => body.replaceChildren(...nodes.filter(Boolean));
  const exit = () => button('🚪 ออกจากห้อง', () => { leaveRoom(session); go('song'); }, 'ghost');

  function lobbyForm() {
    const msg = el('p', { class: 'error', role: 'alert' });
    const name = el('input', { type: 'text', maxlength: '14', placeholder: 'ชื่อเล่นของคุณ', 'aria-label': 'ชื่อเล่น', autocomplete: 'off', oninput: (e) => { session.nick = e.target.value; } });
    name.value = session.nick || session.names[0] || '';
    const code = el('input', { type: 'text', inputmode: 'numeric', maxlength: '5', placeholder: 'รหัสห้อง 5 ตัว', 'aria-label': 'รหัสห้อง', autocomplete: 'off' });
    code.value = session.invite || '';
    const enter = async (isHost) => {
      const digits = code.value.replace(/\D/g, '');
      if (!name.value.trim()) { msg.textContent = 'ใส่ชื่อเล่นก่อนนะ'; return; }
      if (!isHost && digits.length !== 5) { msg.textContent = 'รหัสห้องมี 5 ตัวเลข'; return; }
      create.disabled = join.disabled = true; msg.textContent = 'กำลังเชื่อมต่อ…';
      try {
        const transport = isHost ? await hostTransport() : await joinTransport(digits);
        if (dead) { transport.close(); return; }
        session.nick = name.value;
        session.online = createRoom({ transport, isHost, name: name.value });
        session.invite = '';
        go('room');
      } catch (err) {
        if (dead) return;
        msg.textContent = err.message; create.disabled = join.disabled = false;
      }
    };
    const create = button('➕ สร้างห้องใหม่', () => enter(true), 'gold big');
    const join = button('➡ เข้าห้องเพื่อน', () => enter(false), 'pink big');
    show(
      el('div', { class: 'panel' }, [el('h2', {}, `เต้นพร้อมกันคนละเครื่อง สูงสุด ${MAX_DEVICES} เครื่อง`), name]),
      session.invite ? null : create,
      el('div', { class: 'panel' }, [el('h2', {}, 'มีรหัสจากเพื่อนแล้ว'), code, join]),
      msg,
      el('p', { class: 'note' }, '🔒 ส่งหากันแค่ชื่อเล่นกับคะแนน ภาพกล้องอยู่ในเครื่องของตัวเอง · ใช้ชื่อเล่น ไม่ต้องใส่ชื่อจริง'),
    );
  }

  const roster = (room, note) => el('ul', { class: 'roster' }, room.state.players.map((p) => el('li', { class: p.gone ? 'gone' : '' }, [
    el('b', {}, p.id === room.me ? `${p.name} (คุณ)` : p.name), el('span', {}, p.gone ? 'ออกไปแล้ว' : note(p))])));

  let qrImage = null; // made once, kept while the player list redraws
  function lobby(room) {
    const songRows = []; // the two song rows share one choice
    const link = `${location.origin}${location.pathname}?room=${room.code}`;
    if (!qrImage) {
      qrImage = el('img', { class: 'qr', alt: 'QR Code เข้าห้อง', hidden: '' });
      qrDataUrl(link).then((url) => { qrImage.src = url; qrImage.hidden = false; }, () => {}); // the code and link still work
    }
    const copy = button('🔗 คัดลอกลิงก์ชวนเพื่อน', () => navigator.clipboard?.writeText(link).then(() => { copy.textContent = '✅ คัดลอกแล้ว ส่งให้เพื่อนได้เลย'; }, () => { copy.textContent = link; }), 'blue');
    const setup = session.roomSetup ||= { ...room.state.setup };
    const chips = (items, key) => {
      const row = el('div', { class: 'row' });
      if (key === 'song') songRows.push(row);
      for (const [value, label] of items) row.append(button(label, (e) => {
        setup[key] = value;
        const all = key === 'song' ? songRows.flatMap((r) => [...r.children]) : [...row.children];
        all.forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
      }, 'chip', { 'aria-pressed': String(setup[key] === value) }));
      return row;
    };
    show(
      el('div', { class: 'panel code' }, [el('small', {}, 'รหัสห้อง'), el('b', {}, room.code), qrImage, el('small', {}, 'สแกน QR ด้วยกล้องมือถือเพื่อเข้าห้อง'), copy]),
      roster(room, () => '✔ อยู่ในห้อง'),
      room.isHost ? el('div', { class: 'panel' }, [
        chips([['dance', '💃 เต้นตามโค้ช'], ['touch', '🥊 AR ต่อยบล็อก']], 'mode'),
        el('p', { class: 'note' }, '🔥 เพลงลาตินจาก YouTube (อาจมีโฆษณา)'),
        chips(PICKS.map((p) => [p.name, `🎬 ${p.name}`]), 'song'),
        el('p', { class: 'note' }, '🎵 เพลงในตัวเกม'),
        chips(SONGS.map(([n]) => [n, n]), 'song'),
        chips(Object.entries(DIFFICULTY).map(([id, d], i) => [id, `${'★'.repeat(i + 1)} ${d.th}`]), 'difficulty'),
        chips([30, 60, 90].map((n) => [n, `${n} วินาที`]), 'length'),
        chips([[false, '🕺 ท่าทั้งตัว'], [true, '🙌 ท่าครึ่งตัว (ห้องแคบ)']], 'upper'),
      ]) : el('p', { class: 'status' }, '⏳ รอเจ้าของห้องกดเริ่มเกม'),
      room.isHost ? button('▶ เริ่มเกม', () => room.start({ ...setup, seed: Math.floor(Math.random() * 2 ** 31) }), 'gold big') : null,
      exit(),
    );
  }

  function waiting(room) {
    show(
      dancerImg(state().character, 'roomdancer'),
      el('h2', { class: 'bigword' }, session.skippedRound === room.state.round ? 'รอบนี้นั่งเชียร์เพื่อน' : 'เต้นจบแล้ว! รอเพื่อนก่อน'),
      roster(room, (p) => (p.summary ? `✔ ${p.points.toLocaleString()} คะแนน` : `กำลังเต้น… ${p.points.toLocaleString()}`)),
      room.isHost ? button('ประกาศผลเลย ไม่ต้องรอ', () => room.force(), 'blue') : null,
      exit(),
    );
  }

  function render(room) {
    if (dead) return;
    if (room.error) {
      const text = room.error;
      leaveRoom(session);
      show(el('p', { class: 'error' }, text), button('กลับไปหน้าห้อง', () => go('room'), 'pink'));
      return;
    }
    if (!room.state) { show(el('p', { class: 'status' }, 'กำลังเข้าห้อง…'), exit()); return; }
    const { phase, setup } = room.state, me = room.player();
    if (!me.summary && session.skippedRound !== room.state.round && (phase === 'ready' || (phase === 'playing' && session.playedRound !== room.state.round))) {
      const pick = PICKS.find((p) => p.name === setup.song);
      Object.assign(session, { mode: setup.mode, difficulty: setup.difficulty, length: setup.length,
        song: pick ? pickSong(pick) // same timing on every device, not each one's own taps
          : { type: 'beat', bpm: setup.bpm, offset: 0, name: setup.song, key: `beat:${setup.song}` } });
      go('calibrate');
      return;
    }
    if (phase === 'done') {
      if (stopPodium) return;
      app.textContent = '';
      const rank = ranking(room.state.players.map((p) => ({ name: p.name, summary: p.summary })));
      stopPodium = showPodium(app, header('ประกาศผล'), rank, () => [
        room.isHost ? button('🔁 เล่นอีกรอบ', () => room.again(), 'gold') : el('p', { class: 'note' }, 'รอเจ้าของห้องกด “เล่นอีกรอบ”'),
        exit(),
      ]);
      return;
    }
    if (stopPodium) { go('room'); return; } // the host started a new round
    // redraw only when something visible changed, so the buttons are not replaced under a finger
    const next = JSON.stringify([phase === 'ready' ? 'playing' : phase, room.state.players]);
    if (next === shown) return;
    shown = next;
    if (phase === 'lobby') { session.roomSetup ||= null; lobby(room); }
    else waiting(room);
  }

  if (session.online) {
    off = session.online.on(render);
    render(session.online);
  } else lobbyForm();

  return () => { dead = true; off?.(); stopPodium?.(); };
}
