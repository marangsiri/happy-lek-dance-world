// Local save data. It lives on this device, so it is for fun only: not cheat-proof.
const KEY = 'hlDance.v1';
const fresh = () => ({ version: 1, character: 'star', dc: 0, xp: 0, best: {}, claimed: [], songs: [], settings: { delay: 0.1, skeleton: true, coach: 'neon', reduceMotion: false, voice: true } });

let data = fresh();
try {
  const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (saved?.version === 1) data = { ...data, ...saved, settings: { ...data.settings, ...saved.settings } };
} catch { /* private mode or damaged data: start fresh */ }

export function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* ignore */ } }
export const state = () => data;

export const levelFor = (xp) => {
  let level = 1, need = 500, left = xp;
  while (left >= need) { left -= need; level++; need += 250; }
  return { level, into: left, need };
};

export const STAR_DC = [0, 20, 40, 75, 120, 200];

export function claimReward(matchId, songKey, result) {
  const before = data.best[songKey] || 0;
  if (data.claimed.includes(matchId) || !result.valid) return { dc: 0, xp: 0, bonuses: [], newBest: false, best: before };
  const bonuses = [];
  let dc = STAR_DC[result.stars];
  if (result.maxCombo >= 50) { dc += 100; bonuses.push('Combo 50 +100 DC'); }
  if (result.perfect) { dc += 300; bonuses.push('Perfect Performance +300 DC'); }
  const xp = Math.round(result.percent * 2 + result.stars * 30);
  const newBest = result.percent > before;
  data.dc += dc; data.xp += xp;
  if (newBest) data.best[songKey] = result.percent;
  data.claimed = [...data.claimed, matchId].slice(-200);
  save();
  return { dc, xp, bonuses, newBest, best: Math.max(before, result.percent) };
}

export function rememberSong(song) {
  data.songs = [song, ...data.songs.filter((s) => s.videoId !== song.videoId)].slice(0, 8);
  save();
}

// ----- progress that follows a signed-in player from device to device -----
const GUEST = 'hlDance.guest'; // what this device had before someone signed in
const PARTS = ['dc', 'xp', 'best', 'character'];
export const progress = () => Object.fromEntries(PARTS.map((k) => [k, data[k]]));

/** Show the account's progress. fromGuest: keep what the device had, to give it back at sign-out. */
export function adopt(saved, fromGuest) {
  if (!saved) return;
  if (fromGuest) {
    try { localStorage.setItem(GUEST, JSON.stringify(progress())); } catch { /* private mode */ }
    for (const k of PARTS) if (saved[k] !== undefined) data[k] = saved[k];
  } else {
    // a reward may have arrived while the answer was on its way: never go down
    data.dc = Math.max(data.dc, saved.dc || 0);
    data.xp = Math.max(data.xp, saved.xp || 0);
    for (const [k, v] of Object.entries(saved.best || {})) data.best[k] = Math.max(data.best[k] || 0, v);
  }
  save();
}

/** Sign-out: the next person on this device must not get the last player's coins. */
export function restoreGuest() {
  let guest = null;
  try { guest = JSON.parse(localStorage.getItem(GUEST) || 'null'); localStorage.removeItem(GUEST); } catch { /* private mode */ }
  const blank = fresh();
  for (const k of PARTS) data[k] = guest?.[k] ?? blank[k];
  data.claimed = []; save();
}
