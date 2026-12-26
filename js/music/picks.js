// Ready-made songs from YouTube, played only through the official embedded player.
// Audio-only uploads from the artist's own or "Topic" channel, so there is no music-video story or
// talking before the song. Each played when embedded on the game's web address (26 Dec 2026).
// BPM comes from public tempo listings (Fireball's is unconfirmed); nobody has measured it against
// the upload, so players can tap along on the start screen to line the coach up.
export const PICKS = [
  { id: 'bam4z1PQugU', name: 'Suavemente', artist: 'Elvis Crespo', bpm: 124 },
  { id: '5SXX-pWzOY8', name: 'Conga', artist: 'Gloria Estefan', bpm: 122 },
  { id: 'GJP9ZTsgxJs', name: 'Gasolina', artist: 'Daddy Yankee', bpm: 96 },
  { id: 'kMNPv_HXffQ', name: 'Vivir Mi Vida', artist: 'Marc Anthony', bpm: 105 },
  { id: 'If27FnxvjZA', name: 'Fireball', artist: 'Pitbull ft. John Ryan', bpm: 123 },
  { id: 't3IyUATcAbE', name: 'Despacito', artist: 'Luis Fonsi ft. Daddy Yankee', bpm: 89 },
];

export const pickSong = (p, offset = 0) => ({ type: 'youtube', videoId: p.id, bpm: p.bpm, offset, name: p.name, key: `yt:${p.id}`, pick: true });
