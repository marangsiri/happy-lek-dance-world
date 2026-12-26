// An online room for up to 4 devices. The host keeps the only copy of the truth and sends it to
// everyone; guests send small requests. Only nicknames and scores travel: never pictures or sound.
// No DOM and no network here: the transport is passed in (see peer.js).
import { DIFFICULTY } from '../dance/timeline.js';
import { PICKS } from '../music/picks.js';

export const MAX_DEVICES = 4;
export const SONGS = [['Sunny Steps', 112], ['Neon Party', 124], ['Blue Groove', 118], ['Turbo Paws', 136], ['Fiesta Latina', 126], ['Mambo Paws', 134]];
const HOST = 'host';
const SILENT = 60000; // phones stop running in the background: give a friend a minute to come back

// Everything arriving from the network is untrusted: rebuild it field by field.
const num = (v, max) => (Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : 0);
export const cleanName = (v, fallback = 'ผู้เล่น') => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 14) || fallback;
export const cleanSummary = (s) => ({ valid: s?.valid === true, percent: num(s?.percent, 100), points: num(s?.points, 1e6), stars: num(s?.stars, 5), maxCombo: num(s?.maxCombo, 9999) });
export function cleanSetup(s) {
  const pick = PICKS.find((p) => p.name === s?.song);
  const song = pick ? [pick.name, pick.bpm] : SONGS.find(([name]) => name === s?.song) || SONGS[0];
  return { song: song[0], bpm: song[1], mode: s?.mode === 'touch' ? 'touch' : 'dance',
    difficulty: Object.hasOwn(DIFFICULTY, s?.difficulty) ? s.difficulty : 'easy',
    length: [30, 60, 90].includes(s?.length) ? s.length : 30, upper: s?.upper === true, seed: num(s?.seed, 2 ** 31) };
}

export function createRoom({ transport, isHost, name, now = () => Date.now(), timer = true }) {
  const listeners = new Set();
  const room = { code: transport.code, isHost, me: isHost ? HOST : null, state: null, error: '', left: false };
  const seen = new Map();
  let hostSeen = now(), lastBeat = now(), tick = null;
  // a listener may change screens (adding or removing listeners) while we are calling them
  const emit = () => [...listeners].forEach((fn) => { if (listeners.has(fn)) fn(room); });
  room.on = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
  room.player = () => room.state?.players.find((p) => p.id === room.me) || null;

  const fresh = (id, nick) => ({ id, name: nick, ready: false, points: 0, summary: null, gone: false });
  const unique = (nick) => {
    let out = nick, i = 2;
    while (room.state.players.some((p) => p.name === out)) out = `${nick.slice(0, 12)} ${i++}`;
    return out;
  };

  // ----- host side -----
  function publish() {
    for (const p of room.state.players) if (p.id !== HOST && !p.gone) transport.send(p.id, { t: 'state', you: p.id, state: room.state });
    emit();
  }
  function settle() {
    const s = room.state, here = s.players.filter((p) => !p.gone);
    if (s.phase === 'ready' && here.length && here.every((p) => p.ready)) s.phase = 'playing';
    if (s.phase === 'playing' && here.every((p) => p.summary)) s.phase = 'done';
  }
  function drop(id) {
    const s = room.state, p = s?.players.find((x) => x.id === id);
    if (!p || p.gone) return;
    seen.delete(id);
    if (s.phase === 'lobby') s.players = s.players.filter((x) => x !== p); else p.gone = true;
    settle(); publish();
  }
  function apply(id, msg) {
    const s = room.state, p = s.players.find((x) => x.id === id);
    if (msg.t === 'join' || (msg.t === 'ping' && !p)) { // a ping from someone dropped in the lobby is a rejoin
      if (p) return;
      if (s.phase !== 'lobby') return transport.send(id, { t: 'no', why: 'ห้องนี้กำลังแข่งอยู่ รอรอบหน้านะ' });
      if (s.players.length >= MAX_DEVICES) return transport.send(id, { t: 'no', why: 'ห้องเต็มแล้ว (4 เครื่อง)' });
      s.players.push(fresh(id, unique(cleanName(msg.name))));
    } else if (!p) return;
    else if (p.gone && msg.t !== 'bye') { p.gone = false; if (s.phase === 'done' && !p.summary) p.summary = cleanSummary(); if (msg.t === 'ping') return publish(); }
    if (msg.t === 'join') { /* just added above */ }
    else if (msg.t === 'ping') return transport.send(id, { t: 'state', you: id, state: s });
    else if (msg.t === 'ready' && s.phase === 'ready') p.ready = true;
    else if (msg.t === 'points' && s.phase === 'playing') p.points = num(msg.points, 1e6);
    else if (msg.t === 'final' && s.phase === 'playing' && !p.summary) { p.summary = cleanSummary(msg.summary); p.points = p.summary.points; }
    else if (msg.t === 'skip' && (s.phase === 'ready' || s.phase === 'playing') && !p.summary) { p.ready = true; p.summary = cleanSummary(); }
    else if (msg.t === 'bye') return drop(id);
    else return;
    settle(); publish();
  }

  // ----- messages -----
  transport.onData((id, msg) => {
    if (room.left || !msg || typeof msg !== 'object') return;
    if (isHost) { seen.set(id, now()); apply(id, msg); return; }
    hostSeen = now();
    if (msg.t === 'no') { room.error = cleanName(msg.why, '') && String(msg.why).slice(0, 80); emit(); return; }
    if (msg.t === 'closed') { room.error = 'เจ้าของห้องปิดห้องแล้ว'; emit(); return; }
    if (msg.t !== 'state' || !Array.isArray(msg.state?.players)) return;
    room.me = String(msg.you);
    room.state = { phase: ['lobby', 'ready', 'playing', 'done'].includes(msg.state.phase) ? msg.state.phase : 'lobby',
      round: num(msg.state.round, 1e6), setup: cleanSetup(msg.state.setup),
      players: msg.state.players.slice(0, MAX_DEVICES).map((p) => ({ id: String(p.id), name: cleanName(p.name), ready: p.ready === true,
        points: num(p.points, 1e6), summary: p.summary ? cleanSummary(p.summary) : null, gone: p.gone === true })) };
    emit();
  });
  transport.onClose((id) => {
    if (room.left) return;
    if (isHost) drop(id); else { room.error = 'หลุดจากห้องแล้ว (เจ้าของห้องออกหรือเน็ตหลุด)'; emit(); }
  });

  room.beat = () => { // every few seconds: notice the ones who vanished without saying goodbye
    if (room.left) return;
    // if our own screen was asleep (switched to another app to send the code), nobody else is to blame
    const slept = now() - lastBeat > 8000;
    lastBeat = now();
    if (slept) { hostSeen = now(); for (const id of seen.keys()) seen.set(id, now()); }
    if (isHost) { for (const [id, at] of seen) if (now() - at > SILENT) drop(id); return; }
    transport.send(HOST, { t: 'ping', name: cleanName(name) });
    if (!room.error && now() - hostSeen > SILENT) { room.error = 'ติดต่อเจ้าของห้องไม่ได้'; emit(); }
  };

  // ----- actions -----
  const say = (msg) => { if (room.left) return; if (isHost) apply(HOST, msg); else transport.send(HOST, msg); };
  room.ready = () => say({ t: 'ready' });
  room.skip = () => say({ t: 'skip' }); // no camera this round: watch, so nobody has to wait
  room.points = (points) => say({ t: 'points', points });
  room.final = (summary) => say({ t: 'final', summary: cleanSummary(summary) });
  room.start = (setup) => {
    if (!isHost || room.state.phase !== 'lobby') return;
    Object.assign(room.state, { phase: 'ready', round: room.state.round + 1, setup: cleanSetup(setup) });
    publish();
  };
  // the host need not wait forever for someone who is stuck
  room.force = () => {
    if (!isHost) return;
    const s = room.state;
    if (s.phase === 'ready') s.phase = 'playing';
    else if (s.phase === 'playing') s.phase = 'done';
    publish();
  };
  room.again = () => {
    if (!isHost) return;
    room.state.players = room.state.players.filter((p) => !p.gone).map((p) => fresh(p.id, p.name));
    room.state.phase = 'lobby';
    publish();
  };
  room.leave = () => {
    if (room.left) return;
    if (isHost) for (const p of room.state.players) { if (p.id !== HOST) transport.send(p.id, { t: 'closed' }); }
    else transport.send(HOST, { t: 'bye' });
    room.left = true; clearInterval(tick); listeners.clear();
    setTimeout(() => transport.close(), 300); // let the goodbye go out first
  };

  if (isHost) room.state = { phase: 'lobby', round: 0, setup: cleanSetup(), players: [fresh(HOST, cleanName(name, 'เจ้าของห้อง'))] };
  else transport.send(HOST, { t: 'join', name: cleanName(name) });
  if (timer) tick = setInterval(room.beat, 3000);
  return room;
}
