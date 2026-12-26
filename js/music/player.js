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
export function createBeat(bpm) {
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
  let t0 = 0, next = 0, timer = null, isPlaying = false, turn = 0;
  function schedule() {
    while (t0 + next * beat / 2 < ctx.currentTime + 0.3) {
      const t = t0 + next * beat / 2, on = next % 2 === 0, b = Math.floor(next / 2);
      if (on) { tone(t, 'sine', 140, 45, 0.16, 1); if (b % 2) hiss(t, 1500, 0.14, 0.5); }
      else hiss(t, 7000, 0.05, 0.35);
      const root = bass[Math.floor(b / 4) % 4];
      tone(t, 'triangle', root, root, beat * 0.4, 0.45);
      if (b % 8 >= 4) tone(t, 'square', lead[next % 8], lead[next % 8], beat * 0.3, 0.06);
      next++;
    }
  }
  return {
    unlock() { ctx.resume().catch(() => {}); }, // call from a tap; the song starts later
    async play() {
      const mine = ++turn;
      await ctx.resume();
      if (mine !== turn) return;
      clearInterval(timer);
      if (!t0) t0 = ctx.currentTime + 0.1;
      isPlaying = true; schedule(); timer = setInterval(schedule, 60);
    },
    pause() { turn++; isPlaying = false; clearInterval(timer); ctx.suspend(); },
    now() { return t0 ? ctx.currentTime - t0 : 0; },
    timeAt(perf) { return this.now() - (performance.now() - perf) / 1000; },
    playing() { return isPlaying && ctx.state === 'running'; },
    ended() { return false; },
    destroy() { turn++; isPlaying = false; clearInterval(timer); ctx.close().catch(() => {}); },
  };
}

let apiPromise = null;
function api() {
  apiPromise ||= new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    window.onYouTubeIframeAPIReady = () => resolve(window.YT);
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { apiPromise = null; reject(new Error('โหลด YouTube ไม่ได้ ตรวจอินเทอร์เน็ต')); };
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
  return {
    play() { player.playVideo(); },
    pause() { player.pauseVideo(); },
    restart(at) { seek = { at, since: performance.now() }; player.seekTo(at, true); clockMedia = at; clockPerf = 0; lastRaw = -1; },
    now() { return sync().time; },
    timeAt(perf) { return sync().time - (performance.now() - perf) / 1000; },
    playing() { return sync().running; },
    ended() { return player.getPlayerState() === 0; },
    duration() { return player.getDuration() || 0; },
    destroy() { try { player.destroy(); } catch { /* already gone */ } host.textContent = ''; },
  };
}
