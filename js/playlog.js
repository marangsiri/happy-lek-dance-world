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

/** { today: { people, plays }, all: { people, plays } } or null */
export async function counts() {
  if (!on) return null;
  try { const r = await (await fetch(URL_)).json(); return r.ok ? r : null; } catch { return null; }
}
