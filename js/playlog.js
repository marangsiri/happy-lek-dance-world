// Records who came to play (nickname, game, song) in the teacher's Google Sheet. No pictures or sound.
// The public link answers with counts only. An empty URL switches the whole thing off.
export const URL_ = 'https://script.google.com/macros/s/AKfycbwdoAq0MgKVdS7f0P3RVuHccNWrC73uQc4JouOvgqSNsf7oQOIZwFa2zdiWKVjh-D8c/exec';

export const on = !!URL_;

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
  fetch(URL_, { method: 'POST', mode: 'no-cors', keepalive: true, body: JSON.stringify({ name, game, song, device: device() }) }).catch(() => {});
}

/** { today: { people, plays }, all: { people, plays }, online } or null */
export async function counts() {
  if (!on) return null;
  try {
    const r = await (await fetch(URL_)).json();
    return r.ok ? r : null;
  } catch { return null; }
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
