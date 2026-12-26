import { el, button, confetti } from '../ui.js';
import * as camera from '../pose/camera.js';
import { createExtractor } from '../pose/features.js';
import { mountDancer } from '../avatar/scene.js';
import { mountNeon } from '../avatar/neon.js';
import { createBeat, createYouTube } from '../music/player.js';
import { makeConfig, buildTimeline } from '../dance/timeline.js';
import { scoreKey, summarize, gradeWord, LATE } from '../dance/scoring.js';
import { NEUTRAL, mirrorPose, lerpPose } from '../dance/moves.js';
import { state, save, rememberSong } from '../economy/store.js';

const MILESTONES = { 5: 'NICE MOVES!', 10: 'ON FIRE!', 20: 'DANCE MASTER!', 30: 'UNSTOPPABLE!', 50: 'LEGENDARY!', 100: 'DANCE GOD!' };
const BADGE = { 'PERFECT!': 'perfect', 'AMAZING!': 'amazing', 'EXCELLENT!': 'excellent', 'GREAT!': 'great', 'GOOD!': 'good' };
const COMBO_ART = { 10: 'combo10', 20: 'combo20', 30: 'combo30', 50: 'combo50' };

export function playScreen({ app, session, go }, header) {
  const song = session.song;
  if (!song || !camera.isOn()) { queueMicrotask(() => go(song ? 'calibrate' : 'song')); return null; }

  let dead = false, music = null, timeline = null, config = null, raf = 0, running = false, nextKey = 0, combo = 0, lastLm = 0, lostWarned = false;
  const frames = [], events = [];
  const extractor = createExtractor();

  const coach = el('div', { class: 'coach' });
  const video = el('div', { class: 'yt' });
  const stage = el('div', { class: 'camwrap' });
  const skel = el('canvas', { class: 'skel' });
  const pop = el('div', { class: 'pop', role: 'status' });
  const count = el('div', { class: 'count' });
  const warn = el('div', { class: 'warn', hidden: '' }, '⚠ กล้องมองไม่เห็นตัว ขยับเข้ามาในกรอบ');
  const now = el('div', { class: 'move now' }), next = el('div', { class: 'move next' });
  const score = el('b', {}, '0'), comboEl = el('b', {}, '0'), stars = el('b', { class: 'stars' }, '☆☆☆☆☆');
  const progress = el('i');
  const hud = el('div', { class: 'hud' }, [el('span', {}, ['คะแนน ', score]), stars, el('span', {}, ['Combo ', comboEl])]);
  const happy = el('img', { src: 'assets/mascots/happy.webp', class: 'cheer happy', alt: '' });
  const lek = el('img', { src: 'assets/mascots/lek.webp', class: 'cheer lek', alt: '' });

  stage.append(camera.element(), skel, pop, count, warn, happy, lek);
  camera.element().play().catch(() => {});

  const start = button('▶ เริ่มเต้น', () => begin(), 'gold big', { disabled: '' });
  const pauseBtn = button('⏸ พัก', () => (running ? pause() : resume()), 'blue', { hidden: '' });
  const finishBtn = button('⏹ จบเพลง', () => finish(), 'ghost', { hidden: '' });
  const skelBtn = button('🦴 โครงกระดูก', () => { state().settings.skeleton = !state().settings.skeleton; skel.getContext('2d').clearRect(0, 0, skel.width, skel.height); }, 'ghost');
  const coachLabel = () => (state().settings.coach === 'cartoon' ? '✨ โค้ชเส้น AR' : '🧍 โค้ชตัวการ์ตูน');
  const coachBtn = button(coachLabel(), () => {
    state().settings.coach = state().settings.coach === 'cartoon' ? 'neon' : 'cartoon';
    save(); coachBtn.textContent = coachLabel(); dancer.destroy(); dancer = mountCoach();
  }, 'ghost');
  const hint = el('p', { class: 'note' }, 'โค้ชหันหน้าเข้าหาคุณ ขยับตามแบบส่องกระจก · ป้าย ซ้าย/ขวา คือมือของคุณเอง');
  const panel = el('div', { class: 'tapbox' });

  app.append(header('เต้นเลย!', 'calibrate'), el('main', { class: 'play' }, [
    el('section', { class: 'left' }, [song.type === 'youtube' ? video : null, coach, el('div', { class: 'moves' }, [now, next])]),
    el('section', { class: 'right' }, [hud, el('div', { class: 'progress' }, progress), stage,
      el('div', { class: 'row' }, [start, pauseBtn, finishBtn, coachBtn, skelBtn]), panel, hint]),
  ]));

  const mountCoach = () => (state().settings.coach === 'cartoon'
    ? mountDancer(coach, state().character, { pose: coachPose })
    : mountNeon(coach, { pose: coachPose }));
  let dancer = mountCoach();

  // ----- music -----
  async function setup() {
    if (song.type === 'beat') { music = createBeat(song.bpm); start.disabled = false; return; }
    panel.append(el('p', {}, 'กำลังโหลดวิดีโอ…'));
    try {
      const yt = await createYouTube(video, song.videoId, { onError: (m) => !dead && showError(m) });
      if (dead) { yt.destroy(); return; }
      music = yt;
      tapPanel(); start.disabled = false;
    } catch (err) { if (!dead) showError(err.message); }
  }

  function showError(message) {
    running = false; panel.hidden = false; pauseBtn.hidden = finishBtn.hidden = true;
    start.disabled = true;
    panel.textContent = '';
    panel.append(el('p', { class: 'error' }, message), button('เลือกเพลงอื่น', () => go('song'), 'pink'));
  }

  function tapPanel() {
    let taps = [];
    const bpm = el('input', { type: 'number', min: '60', max: '200', value: String(song.bpm), step: '0.01', 'aria-label': 'BPM',
      onchange: (e) => { song.bpm = Math.min(200, Math.max(60, Number(e.target.value) || 120)); e.target.value = song.bpm; } });
    const info = el('span', {}, 'เปิดเพลงในวิดีโอ แล้วแตะปุ่มตามจังหวะ 8 ครั้ง');
    const tap = button('👆 Tap BPM', () => {
      if (!music.playing()) { info.textContent = 'กดเล่นวิดีโอก่อน แล้วค่อยเคาะ'; return; }
      const t = music.now();
      if (taps.length && t - taps[taps.length - 1] > 2) taps = [];
      taps.push(t); taps = taps.slice(-16);
      if (taps.length < 4) { info.textContent = `เคาะต่อ… ${taps.length}`; return; }
      // least-squares line through (beat number, tap time): period = slope, offset = intercept
      const rough = (taps[taps.length - 1] - taps[0]) / (taps.length - 1);
      const n = taps.map((x) => Math.round((x - taps[0]) / rough));
      const mn = n.reduce((p, q) => p + q, 0) / n.length, mt = taps.reduce((p, q) => p + q, 0) / taps.length;
      const slope = n.reduce((p, q, k) => p + (q - mn) * (taps[k] - mt), 0) / (n.reduce((p, q) => p + (q - mn) ** 2, 0) || 1);
      song.bpm = Math.round(Math.min(200, Math.max(60, 60 / (slope || rough))) * 100) / 100;
      const beat = 60 / song.bpm;
      song.offset = (((mt - mn * beat) % beat) + beat) % beat;
      bpm.value = song.bpm;
      info.textContent = `จังหวะ ${song.bpm} BPM (เคาะ ${taps.length} ครั้ง) พร้อมแล้วกดเริ่มเต้น`;
    }, 'pink');
    panel.textContent = '';
    panel.append(tap, el('label', {}, ['BPM ', bpm]), info);
  }

  // ----- game -----
  function begin() {
    if (!music) return;
    let title = '';
    if (song.type === 'youtube') {
      title = video.querySelector('iframe')?.title || '';
      music.restart(0);
      rememberSong({ videoId: song.videoId, bpm: song.bpm, offset: song.offset, title: title === 'YouTube video player' ? '' : title });
    }
    music.play(); // must run directly inside the tap (iOS)
    const duration = music.duration?.() || Infinity;
    config = makeConfig({ videoId: song.videoId, bpm: song.bpm, offset: song.offset, difficulty: session.difficulty, length: session.length, hardEnd: duration - 1, upperOnly: session.upperOnly });
    timeline = buildTimeline(config);
    if (!timeline.keys.length) { music.pause(); config = null; showError('เพลงนี้สั้นเกินไปสำหรับเกม'); return; }
    extractor.reset(); // learn the standing position during the countdown
    frames.length = 0; events.length = 0; nextKey = 0; combo = 0; running = true;
    start.hidden = true; pauseBtn.hidden = false; finishBtn.hidden = false; panel.hidden = true;
    lastLm = performance.now();
    if (song.type === 'youtube') video.scrollIntoView({ block: 'start', behavior: 'smooth' });
    cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
  }

  function pause() { running = false; music?.pause(); pauseBtn.textContent = '▶ เล่นต่อ'; }
  function resume() { if (!camera.isOn()) { go('calibrate'); return; } camera.element().play().catch(() => {}); music.play(); running = true; pauseBtn.textContent = '⏸ พัก'; lastLm = performance.now(); }

  camera.onLost(() => {
    pause(); start.hidden = pauseBtn.hidden = true; panel.hidden = false; panel.textContent = '';
    panel.append(el('p', { class: 'error' }, 'กล้องหยุดทำงาน'), button('📷 เปิดกล้องใหม่', () => go('calibrate'), 'pink'));
  });

  camera.onFrame((lm, captured) => {
    if (state().settings.skeleton) camera.drawSkeleton(skel, lm);
    const pose = extractor.extract(lm, camera.aspect());
    if (pose) lastLm = performance.now();
    if (!running || !music.playing()) return;
    frames.push({ t: music.timeAt(captured) - state().settings.delay, pose });
    if (frames.length > 6000) frames.shift();
  });

  function coachPose() {
    if (!timeline || !music) return NEUTRAL;
    const t = music.now();
    let i = timeline.keys.findIndex((k) => k.time > t);
    if (i < 0) i = timeline.keys.length;
    const nextK = timeline.keys[i], prev = timeline.keys[i - 1];
    const lead = Math.min(0.4, timeline.gap * 0.5);
    let pose = prev ? prev.pose : NEUTRAL;
    if (nextK && nextK.time - t < lead) pose = lerpPose(pose, nextK.pose, 1 - (nextK.time - t) / lead);
    const beat = (t - config.offset) * config.bpm / 60;
    const bounce = Math.abs(Math.sin(beat * Math.PI)) * 0.025;
    return mirrorPose({ ...pose, crouch: (pose.crouch || 0) + bounce });
  }

  function label(step, title) {
    if (!step) return [el('small', {}, title), el('b', {}, '—')];
    const m = step.move;
    const side = m.side === 'L' ? 'ซ้าย' : m.side === 'R' ? 'ขวา' : 'สองข้าง';
    return [el('small', {}, `${title} · ${side}`), el('span', { class: 'icon', 'data-side': m.side }, m.icon), el('b', {}, m.th), el('small', {}, m.en)];
  }

  let shown = -2;
  function tick() {
    if (dead) return;
    const t = music.now();
    const found = timeline.steps.findIndex((s) => t < s.end - timeline.gap * 0.5);
    const idx = found < 0 ? timeline.steps.length : found;
    if (idx !== shown) {
      shown = idx;
      now.replaceChildren(...label(timeline.steps[idx], 'ท่านี้'));
      next.replaceChildren(...label(timeline.steps[idx + 1], 'ท่าต่อไป'));
    }
    const left = timeline.start - t;
    count.textContent = running && left > 0 && left <= 3.2 ? String(Math.ceil(left - 0.2) || 'GO!') : '';
    if (running && left > 3.2) count.textContent = 'เตรียมตัว!';
    progress.style.width = `${Math.max(0, Math.min(1, (t - timeline.start) / (timeline.end - timeline.start))) * 100}%`;
    warn.hidden = !(running && performance.now() - lastLm > 1000);
    lostWarned = !warn.hidden;

    while (running && nextKey < timeline.keys.length && t - state().settings.delay > timeline.keys[nextKey].time + LATE + 0.15) {
      judge(timeline.keys[nextKey], timeline.keys[nextKey - 1]); nextKey++;
    }
    if (running && (nextKey >= timeline.keys.length || music.ended())) { finish(); return; }
    raf = requestAnimationFrame(tick);
  }

  function judge(key, prevKey) {
    const e = scoreKey(frames, key, prevKey);
    events.push(e);
    const s = summarize(events);
    score.textContent = s.points.toLocaleString();
    stars.textContent = '★'.repeat(s.stars) + '☆'.repeat(5 - s.stars);
    comboEl.textContent = s.combo;
    if (e.skipped) return;
    combo = s.combo;
    const word = gradeWord(e.score, events.length);
    const milestone = e.score >= 0.6 ? MILESTONES[combo] : null;
    const art = COMBO_ART[combo] && milestone ? `badges/${COMBO_ART[combo]}` : BADGE[word] ? `feedback/${BADGE[word]}` : null;
    pop.replaceChildren(
      art ? el('img', { src: `assets/${art}.webp`, alt: word }) : el('b', { class: e.score < 0.3 ? 'low' : '' }, word),
      milestone ? el('b', {}, milestone) : e.score >= 0.68 ? el('span', {}, ['✨', '💖', '⚡', '💎', '🔥', '⭐'][events.length % 6].repeat(3)) : '');
    pop.classList.remove('show'); void pop.offsetWidth; pop.classList.add('show');
    for (const m of [happy, lek]) { m.classList.toggle('jump', e.score >= 0.68); m.classList.toggle('sad', e.score < 0.3); }
    if (milestone) confetti(stage, 40);
  }

  function finish() {
    if (!config || session.result?.config.matchId === config.matchId) return;
    running = false;
    const t = music.now();
    while (nextKey < timeline.keys.length && timeline.keys[nextKey].time + LATE < t) { judge(timeline.keys[nextKey], timeline.keys[nextKey - 1]); nextKey++; }
    // stopping early counts the unplayed beats as misses, so it cannot inflate the score;
    // beats the video itself cut off are not the dancer's fault and are dropped
    for (; !music.ended() && nextKey < timeline.keys.length; nextKey++) events.push({ moveIndex: nextKey, accuracy: 0, timing: 0, completion: 0, score: 0, coverage: 0, skipped: false, lost: false, unplayed: true });
    session.result = { config, summary: summarize(events), songKey: `${song.key}:${config.difficulty}:${session.length}${config.upperOnly ? ':half' : ''}` };
    go('result');
  }

  const hidden = () => { if (document.hidden && running) pause(); };
  document.addEventListener('visibilitychange', hidden);
  setup();

  return () => {
    dead = true; running = false; cancelAnimationFrame(raf);
    document.removeEventListener('visibilitychange', hidden);
    camera.onFrame(null); camera.onLost(null);
    music?.destroy(); dancer.destroy();
  };
}
