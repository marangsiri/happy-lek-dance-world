// Ready-made songs from YouTube, played only through the official embedded player.
// Each was checked to play when embedded on the game's own web address (26 Dec 2026).
// BPM comes from public tempo listings; nobody has measured it against the video, so players
// can tap along on the start screen to line the coach up.
export const PICKS = [
  { id: '7zp1TbLFPp8', name: 'Danza Kuduro', artist: 'Don Omar ft. Lucenzo', bpm: 130 },
  { id: 'pRpeEdMmmQ0', name: 'Waka Waka', artist: 'Shakira', bpm: 127 },
  { id: 'EK_LN3XEcnw', name: 'Mambo No. 5', artist: 'Lou Bega', bpm: 174 },
  { id: 'wnJ6LuUFpMo', name: 'Mi Gente', artist: 'J Balvin, Willy William', bpm: 105 },
  { id: 'YXnjy5YlDwk', name: 'Vivir Mi Vida', artist: 'Marc Anthony', bpm: 105 },
  { id: 'kJQP7kiw5Fk', name: 'Despacito', artist: 'Luis Fonsi ft. Daddy Yankee', bpm: 89 },
];

export const pickSong = (p, offset = 0) => ({ type: 'youtube', videoId: p.id, bpm: p.bpm, offset, name: p.name, key: `yt:${p.id}`, pick: true });
