// Two music sources with one interface:
// { play(), pause(), timeAt(perfMs), now(), playing(), ended(), destroy() }

export function parseVideoId(text) {
  const s = (text || '').trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  try {
    const u = new URL(s.startsWith('http') ? s : `https://${s}`);
    const host = u.hostname.replace(/^(www|m|music)\./, '');
    let id = null;
    if (host === 'youtu.be') id = u.pathname.slice(1, 12);
    else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      id = u.searchParams.get('v') || (u.pathname.match(/\/(shorts|embed|live)\/([\w-]{11})/) || [])[2];
    }
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch { return null; }
}

// Original built-in beats, synthesised with WebAudio (no recordings, no licence issue).
export const LATIN = ['Fiesta Latina', 'Mambo Paws'];

export function createBeat(bpm, name) {
  const latin = LATIN.includes(name);
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const out = ctx.createGain(); out.gain.value = 0.5; out.connect(ctx.destination);
  const beat = 60 / bpm;
  const noise = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate);
  noise.getChannelData(0).forEach((_, i, a) => { a[i] = Math.random() * 2 - 1; });
  const env = (t, peak, dur) => {
    const g = ctx.createGain(); g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur); g.connect(out); return g;
  };
  const tone = (t, type, f0, f1, dur, peak) => {
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    o.connect(env(t, peak, dur)); o.start(t); o.stop(t + dur);
  };
  const hiss = (t, freq, dur, peak) => {
    const s = ctx.createBufferSource(); s.buffer = noise;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = freq;
    s.connect(f); f.connect(env(t, peak, dur)); s.start(t); s.stop(t + dur);
  };
  const bass = [65.4, 65.4, 87.3, 98]; const lead = [523, 659, 784, 659, 587, 698, 880, 698];
  let t0 = 0, next = 0, timer = null, isPlaying = false;
  let duckEnd = 0;
  let heard = 0, heardAt = 0; // last audio time seen, and when (page clock, seconds)
  // one eighth note of the Latin groove; two bars make the clave pattern
  const CHORDS = [[220, 262, 330], [294, 349, 440], [330, 415, 494], [330, 415, 494]]; // Am Dm E E
  function salsa(t, n) {
    const s = n % 16, e = n % 8, chord = CHORDS[Math.floor(n / 8) % 4], root = chord[0] / 4;
    if (e % 2 === 0) { tone(t, 'sine', 130, 48, 0.13, 0.8); tone(t, 'square', 560, 545, 0.07, 0.07); tone(t, 'square', 845, 830, 0.07, 0.05); } // drum + cowbell
    if ([0, 3, 6, 10, 12].includes(s)) tone(t, 'sine', 2400, 2300, 0.05, 0.4);            // clave
    if (e === 3 || e === 7) { tone(t, 'sine', 260, 205, 0.17, 0.55); tone(t + beat / 4, 'sine', 330, 270, 0.09, 0.3); } // congas
    hiss(t, 8000, 0.04, e % 2 ? 0.28 : 0.14);                                             // maracas
    if (e === 3 || e === 6) tone(t, 'triangle', e === 3 ? root : root * 1.5, e === 3 ? root : root * 1.5, beat * 0.8, 0.55); // bass
    if ([0, 2, 3, 5, 7, 9, 10, 12, 14].includes(s)) {                                     // piano
      const f = chord[[0, 2, 1, 2, 0][s % 5]];
      tone(t, 'triangle', f * 2, f * 2, beat * 0.35, 0.16); tone(t, 'triangle', f, f, beat * 0.35, 0.12);
    }
    if (n % 64 >= 32 && [0, 3, 6].includes(s)) for (const f of chord) tone(t, 'sawtooth', f * 2, f * 2, beat * 0.45, 0.035); // horns
  }
  function schedule() {
    while (t0 + next * beat / 2 < ctx.currentTime + 0.3) {
      const t = t0 + next * beat / 2, on = next % 2 === 0, b = Math.floor(next / 2);
      if (latin) { salsa(t, next); next++; continue; }
      if (on) { tone(t, 'sine', 140, 45, 0.16, 1); if (b % 2) hiss(t, 1500, 0.14, 0.5); }
      else hiss(t, 7000, 0.05, 0.35);
      const root = bass[Math.floor(b / 4) % 4];
      tone(t, 'triangle', root, root, beat * 0.4, 0.45);
      if (b % 8 >= 4) tone(t, 'square', lead[next % 8], lead[next % 8], beat * 0.3, 0.06);
      next++;
    }
  }
  // The game follows the sound. If the sound stalls (blocked, no speaker, a phone call) it carries on
  // with the page clock instead of freezing, and lines the music up again when the sound returns.
  function time() {
    if (!t0) return 0;
    const audio = ctx.currentTime, page = performance.now() / 1000;
    const stall = isPlaying && page - heardAt > 0.5 ? page - heardAt : 0;
    if (audio !== heard) {
      if (stall) { t0 -= stall - (audio - heard); next = Math.max(next, Math.ceil((audio - t0) / (beat / 2))); }
      heard = audio; heardAt = page;
      return audio - t0;
    }
    return audio - t0 + stall;
  }
  const mark = () => { heard = ctx.currentTime; heardAt = performance.now() / 1000; };
  return {
    // lower the song for a moment; a short dip never cuts a longer one short
    duck(sec = 0.35) { const t = ctx.currentTime; duckEnd = Math.max(duckEnd, t + sec); out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(0.2, t); out.gain.setValueAtTime(0.2, duckEnd - 0.34); out.gain.linearRampToValueAtTime(0.5, duckEnd); },
    unlock() { ctx.resume().catch(() => {}); }, // call from a tap; the song starts later
    play() {
      ctx.resume().catch(() => {}); // never waited for: a blocked browser may not answer
      clearInterval(timer);
      if (!t0) t0 = ctx.currentTime + 0.1;
      if (!isPlaying) mark();
      isPlaying = true; schedule(); timer = setInterval(schedule, 60);
    },
    pause() { const at = time(); isPlaying = false; clearInterval(timer); if (t0) t0 = ctx.currentTime - at; ctx.suspend(); },
    now: time,
    timeAt(perf) { return time() - (performance.now() - perf) / 1000; },
    playing() { return isPlaying; },            // the game runs, with or without sound
    audible() { return ctx.state === 'running'; },
    ended() { return false; },
    destroy() { isPlaying = false; clearInterval(timer); ctx.close().catch(() => {}); },
  };
}

let apiPromise = null;
function api() {
  apiPromise ||= new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    // a school network or ad blocker can stop the second half of YouTube's script without an error
    const limit = setTimeout(() => { apiPromise = null; reject(new Error('โหลด YouTube ไม่ได้ เน็ตหรือตัวบล็อกโฆษณาอาจกั้นอยู่')); }, 15000);
    window.onYouTubeIframeAPIReady = () => { clearTimeout(limit); resolve(window.YT); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { clearTimeout(limit); apiPromise = null; reject(new Error('โหลด YouTube ไม่ได้ ตรวจอินเทอร์เน็ต')); };
    document.head.appendChild(s);
  });
  return apiPromise;
}

const ERRORS = { 2: 'ลิงก์วิดีโอไม่ถูกต้อง', 5: 'เบราว์เซอร์เล่นวิดีโอนี้ไม่ได้', 100: 'ไม่พบวิดีโอ หรือเป็นวิดีโอส่วนตัว',
  101: 'เจ้าของเพลงไม่อนุญาตให้เล่นนอก YouTube', 150: 'เจ้าของเพลงไม่อนุญาตให้เล่นนอก YouTube',
  153: 'YouTube ปฏิเสธการฝัง (ต้องเปิดผ่านเว็บ https ไม่ใช่เปิดไฟล์ตรง ๆ)' };

// The player must stay visible (>= 200x200) with nothing on top of it (YouTube terms).
export async function createYouTube(host, videoId, { onError, onState } = {}) {
  const YT = await api();
  const el = document.createElement('div'); host.appendChild(el);
  let player, clockMedia = 0, clockPerf = 0, lastRaw = -1, lastMoved = 0, seek = null;
  await new Promise((resolve, reject) => {
    const limit = setTimeout(() => reject(new Error('YouTube ไม่ตอบสนอง')), 15000);
    player = new YT.Player(el, {
      videoId, width: '100%', height: '100%',
      playerVars: { playsinline: 1, rel: 0, origin: location.origin },
      events: {
        onReady: () => { clearTimeout(limit); resolve(); },
        onStateChange: (e) => onState?.(e.data),
        onError: (e) => { clearTimeout(limit); const msg = ERRORS[e.data] || 'เล่นวิดีโอไม่ได้';
          onError?.(msg); reject(new Error(msg)); },
      },
    });
  });
  player.getIframe().referrerPolicy = 'strict-origin-when-cross-origin';

  // getCurrentTime() updates in steps: interpolate with the page clock, never run backwards
  function sync() {
    const now = performance.now(), raw = player.getCurrentTime() || 0;
    // seekTo is asynchronous: ignore the old position until the player has really jumped
    if (seek) {
      if (Math.abs(raw - seek.at) < 1.5 || now - seek.since > 6000) seek = null;
      else return { time: seek.at, running: false };
    }
    if (raw !== lastRaw) { lastRaw = raw; lastMoved = now; }
    const running = player.getPlayerState() === 1 && now - lastMoved < 600;
    const guess = clockPerf && running ? clockMedia + (now - clockPerf) / 1000 * (player.getPlaybackRate() || 1) : clockMedia;
    const err = raw - guess;
    if (!clockPerf || Math.abs(err) > 0.6) clockMedia = raw;              // seek / big drift: snap
    else if (running) clockMedia = Math.max(clockMedia, guess + err * 0.08); // small drift: ease in
    clockPerf = now;
    return { time: clockMedia, running };
  }
  let loud = null, duckTimer = null, duckEnd = 0;
  return {
    // lower the song for a moment so the hit sound is heard (iPhone and iPad ignore volume changes)
    duck(sec = 0.28) {
      if (!player.getVolume || !player.setVolume) return;
      loud ??= player.getVolume(); player.setVolume(Math.round(loud * 0.4));
      duckEnd = Math.max(duckEnd, performance.now() + sec * 1000);
      clearTimeout(duckTimer); duckTimer = setTimeout(() => { player.setVolume?.(loud); loud = null; }, duckEnd - performance.now());
    },
    play() { player.playVideo(); },
    pause() { player.pauseVideo(); },
    restart(at) { seek = { at, since: performance.now() }; player.seekTo(at, true); clockMedia = at; clockPerf = 0; lastRaw = -1; },
    now() { return sync().time; },
    timeAt(perf) { return sync().time - (performance.now() - perf) / 1000; },
    playing() { return sync().running; },
    ended() { return player.getPlayerState() === 0; },
    duration() { return player.getDuration() || 0; },
    destroy() { clearTimeout(duckTimer); try { player.destroy(); } catch { /* already gone */ } host.textContent = ''; },
  };
}
