// Records who came to play (nickname, game, song) in the teacher's Google Sheet. No pictures or sound.
// The public link answers with counts only. An empty URL switches the whole thing off.
export const URL_ = 'https://script.google.com/macros/s/AKfycbwdoAq0MgKVdS7f0P3RVuHccNWrC73uQc4JouOvgqSNsf7oQOIZwFa2zdiWKVjh-D8c/exec';

export const on = !!URL_;

// the signed-in player on this device: { name, token }. The PIN itself is never kept.
const ME = 'hlDance.me';
export function me() {
  try { const m = JSON.parse(localStorage.getItem(ME) || 'null'); return m?.name && m?.token ? m : null; } catch { return null; }
}
export function setMe(m) {
  try { m ? localStorage.setItem(ME, JSON.stringify({ name: m.name, token: m.token })) : localStorage.removeItem(ME); } catch { /* private mode */ }
}
const sameName = (a, b) => String(a || '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase() === String(b || '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
// friends taking turns on this device sign in too; their tickets are forgotten when the page closes
let friends = [];
export const addFriend = (m) => { friends = [...friends.filter((f) => !sameName(f.name, m.name)), { name: m.name, token: m.token }]; };
export const forgetFriends = () => { friends = []; };
/** A ticket goes only with its owner's name. */
export const tokenFor = (name) => [me(), ...friends].find((m) => m && sameName(m.name, name))?.token;

/** kind: 'register' | 'login' | 'me'. The answer, or { ok: false, error } ('old' = script not updated, 'net') */
export async function account(kind, body) {
  // an older script would write this request into the sheet as a game: ask what it understands first
  const first = await counts();
  if (!first) return { ok: false, error: 'net' };
  if (!first.accounts) return { ok: false, error: 'old' };
  try {
    return await (await fetch(URL_, { method: 'POST', body: JSON.stringify({ ...body, kind }) })).json();
  } catch { return { ok: false, error: 'net' }; }
}

function device() {
  try {
    let id = localStorage.getItem('hlDance.device');
    if (!id) { id = Math.random().toString(36).slice(2, 10); localStorage.setItem('hlDance.device', id); }
    return id;
  } catch { return ''; }
}

/** Fire and forget: the game never waits for it and never fails because of it. */
export function played(name, game, song) {
  if (!on) return;
  fetch(URL_, { method: 'POST', mode: 'no-cors', keepalive: true, body: JSON.stringify({ name, game, song, token: tokenFor(name), device: device() }) }).catch(() => {});
}

/** { today: { people, plays }, all: { people, plays }, online } or null */
export async function counts() {
  if (!on) return null;
  try {
    const r = await (await fetch(URL_)).json();
    return r.ok ? r : null;
  } catch { return null; }
}

let ranks = false; // the script can keep scores (an older one would write them as plays)

/** The teacher's history for one day ('' = today). { ok } or { ok: false, error: 'code'|'locked'|'off'|'old'|'net' } */
export async function admin(code, day, reset) {
  // an older script would write this request into the sheet as a game: ask what it understands first
  const first = await counts();
  if (!first) return { ok: false, error: 'net' };
  if (!first.admin) return { ok: false, error: 'old' };
  try {
    return await (await fetch(URL_, { method: 'POST', body: JSON.stringify({ kind: 'admin', code, day, reset }) })).json();
  } catch { return { ok: false, error: 'net' }; }
}

/** A finished round with its score. */
export function scored(name, game, song, round, s) {
  if (!ranks) return Promise.resolve();
  return fetch(URL_, { method: 'POST', mode: 'no-cors', keepalive: true, body: JSON.stringify({ kind: 'score', name, game, song, token: tokenFor(name), round: `${round}:${device()}`, points: s.points, percent: s.percent, stars: s.stars }) }).catch(() => {});
}

/** { today: [[name, points, bestPercent, rounds]], all: [...] } or null */
export async function board() {
  try { const r = await (await fetch(`${URL_}?page=board`)).json(); return r.ok && Array.isArray(r.all) ? r : null; } catch { return null; }
}

// "Who is online": a small signal while the game is open, answered with the nicknames of everyone
// else who is here. Only started once the script says it understands it (an older script would write
// every signal into the sheet as a game).
let beat = () => {};
/** Tell the others at once (a new screen or a new name). */
export const now = () => beat();

export async function watch(status, show) {
  const first = await counts();
  if (!first || first.online === undefined) return;
  ranks = !!first.ranks;
  let last = 0;
  const send = async (gone) => {
    const s = status();
    last = Date.now();
    try {
      // a plain-text body keeps this a "simple" request, so the answer can be read
      const r = await (await fetch(URL_, { method: 'POST', keepalive: true, body: JSON.stringify({ kind: 'ping', name: s.name, doing: s.doing, gone, device: device() }) })).json();
      if (!gone && r.who) show(r.who);
    } catch { /* the game never depends on this */ }
  };
  if (first.who) show(first.who);
  beat = () => { if (Date.now() - last > 4000) send(false); };
  send(false);
  setInterval(() => { if (!document.hidden) send(false); }, 30000);
  document.addEventListener('visibilitychange', () => send(document.hidden));
  addEventListener('pagehide', () => send(true));
}
