// 1-4 players take turns on the same song and the same seed. Names live in memory only:
// they are never saved or sent anywhere.
export const MAX_PLAYERS = 4;

/** Best first. A round the camera could not judge ranks below every judged one; equal scores share a place. */
export function ranking(players) {
  const key = (p) => [p.summary?.valid ? 1 : 0, p.summary?.percent ?? -1, p.summary?.points ?? 0];
  const cmp = (a, b) => key(b).reduce((r, v, i) => r || v - key(a)[i], 0);
  const list = players.filter((p) => p.summary).sort(cmp);
  let place = 0;
  return list.map((p, i) => { if (!i || cmp(list[i - 1], p)) place = i + 1; return { name: p.name, summary: p.summary, place }; });
}

export function createMatch(names, seed = Math.floor(Math.random() * 2 ** 31)) {
  const players = names.slice(0, MAX_PLAYERS).map((n, i) => ({ name: String(n || '').trim().slice(0, 14) || `ผู้เล่น ${i + 1}`, summary: null }));
  let turn = 0;
  return {
    seed, players,
    get turn() { return turn; },
    get current() { return players[turn] || null; },
    get done() { return turn >= players.length; },
    record(summary) { if (turn < players.length) players[turn++].summary = summary; },
    ranking: () => ranking(players),
  };
}
