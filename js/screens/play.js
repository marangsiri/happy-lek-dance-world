import { el, button, confetti, dancerImg } from '../ui.js';
import * as camera from '../pose/camera.js';
import { createExtractor } from '../pose/features.js';
import { mountNeon } from '../avatar/neon.js';
import { createBeat, createYouTube } from '../music/player.js';
import * as sfx from '../music/sfx.js';
import * as voice from '../music/voice.js';
import { makeConfig, buildTimeline } from '../dance/timeline.js';
import { scoreKey, summarize, gradeWord, accuracy, visibleFor, starsFor, LATE } from '../dance/scoring.js';
import { buildTargets, createTouchGame, summarizeTouch } from '../dance/targets.js';
import { createTouchLayer } from './touch-layer.js';
import { NEUTRAL, mirrorPose, lerpPose } from '../dance/moves.js';
import { state, save, rememberSong, claimReward } from '../economy/store.js';
import * as playlog from '../playlog.js';
import * as account from '../account.js';

const MILESTONES = { 5: 'NICE MOVES!', 10: 'ON FIRE!', 20: 'DANCE MASTER!', 30: 'UNSTOPPABLE!', 50: 'LEGENDARY!', 100: 'DANCE GOD!' };
const BADGE = { 'PERFECT!': 'perfect', 'AMAZING!': 'amazing', 'EXCELLENT!': 'excellent', 'GREAT!': 'great', 'GOOD!': 'good' };
const COMBO_ART = { 10: 'combo10', 20: 'combo20', 30: 'combo30', 50: 'combo50' };

export function playScreen({ app, session, go }, header) {
  const song = session.song;
  const noCam = session.noCam;
  const touch = session.mode === 'touch' && !noCam;
  const room = session.online;
  if (!song || (!noCam && !camera.isOn())) { queueMicrotask(() => go(room ? 'room' : song ? 'calibrate' : 'song')); return null; }

  let dead = false, music = null, timeline = null, config = null, raf = 0, running = false, nextKey = 0, combo = 0, lastLm = 0;
  const frames = [], events = [];
  let offRoom = null;
  let game = null, layer = null, lastSeenLm = null, logged = false;
  const extractor = createExtractor();

  const coach = el('div', { class: 'coach' });
  const video = el('div', { class: 'yt' });
  const stage = el('div', { class: 'camwrap' });
  const skel = el('canvas', { class: 'skel' });
  const pop = el('div', { class: 'pop', role: 'status' });
  const count = el('div', { class: 'count' });
  const warn = el('div', { class: 'warn', hidden: '' }, '⚠ กล้องมองไม่เห็นตัว ขยับเข้ามาในกรอบ');
  const now = el('div', { class: 'move now' }), next = el('div', { class: 'move next' });
  // the coming move, shown as a figure, and a bar that fills until it is time to change
  const preview = el('div', { class: 'preview' }), upcoming = el('div', { class: 'upcoming' }, [preview, next]);
  const beatbar = el('div', { class: 'beatbar', hidden: '' }, [el('b'), el('i', {}, el('u'))]);
  let nextStep = null;
  const score = el('b', {}, '0'), comboEl = el('b', {}, '0'), stars = el('b', { class: 'stars' }, '☆☆☆☆☆');
  const progress = el('i');
  const hud = el('div', { class: 'hud' }, [el('span', {}, ['คะแนน ', score]), stars, el('span', {}, ['Combo ', comboEl])]);
  const happy = el('img', { src: 'assets/mascots/happy.webp', class: 'cheer happy', alt: '' });
  const lek = el('img', { src: 'assets/mascots/lek.webp', class: 'cheer lek', alt: '' });

  const fx = el('canvas', { class: 'fx' });
  const match = el('div', { class: 'match', hidden: '' }, [el('b'), el('i', {}, el('u'))]);
  const demo = el('div', { class: 'demo' });
  const say = el('div', { class: 'say', 'aria-hidden': 'true' }); // the spoken cheer, as words
  const me = el('figure', { class: 'mini' }, [dancerImg(state().character), el('figcaption', {}, session.match && (session.match.players.length > 1 || session.names[0]?.trim()) ? session.match.current.name : 'คุณ')]);

  if (!noCam) { stage.append(camera.element(), skel, fx, warn, happy, lek); camera.element().play().catch(() => {}); }
  if (noCam) hud.hidden = true;
  if (touch) { stage.append(demo, me, count, say); layer = createTouchLayer(fx); }
  else coach.append(me, pop, count, beatbar, say);
  // the box takes the camera's own shape, so the picture fills it on phones and computers alike
  const fit = () => { if (!noCam) stage.style.setProperty('--ar', camera.aspect()); };
  fit();

  const start = button('▶ เริ่มเต้น', () => begin(), 'gold big', { disabled: '' });
  const pauseBtn = button('⏸ พัก', () => (running ? pause() : resume()), 'blue', { hidden: '' });
  const finishBtn = button('⏹ จบเพลง', () => finish(), 'ghost', { hidden: '' });
  const skelBtn = button('🦴 โครงกระดูก', () => { state().settings.skeleton = !state().settings.skeleton; skel.getContext('2d').clearRect(0, 0, skel.width, skel.height); }, 'ghost', noCam || touch ? { hidden: '' } : {});
  const hint = el('p', { class: 'note' }, touch
    ? 'ทำตอนบล็อกมาถึงเส้นสีขาว (เอามือหรือเท้าแตะบล็อกก็ได้) · 🤛🤜 ต่อย · 👏 ตบมือ · 🦶 เตะ (เมื่อกล้องเห็นขา) · 👣 ก้าวซ้าย/ขวา · ⬆ กระโดด · ⬇ ย่อ · 🙌 ชูสองมือ (ดูท่าจากหุ่นมุมซ้าย)'
    : 'โค้ชหันหน้าเข้าหาคุณ ขยับตามแบบส่องกระจก · ป้าย ซ้าย/ขวา คือมือของคุณเอง');
  const panel = el('div', { class: 'tapbox' });
  const yt = song.type === 'youtube' ? video : null;

  const rivals = el('div', { class: 'rivals', hidden: '' });
  // phones stop the sound after a call, a lock or an app switch: one tap starts it again
  const unstick = button('👆 แตะเพื่อเปิดเพลง / เล่นต่อ', () => { sfx.unlock(); music.play(); if (!noCam) camera.element().play().catch(() => {}); unstick.hidden = true; }, 'gold big unstick', { hidden: '' });
  let stuckSince = 0;
  // an advert or a slow video can eat the start of the song: begin it again from the top
  const againBtn = button('↺ เริ่มเพลงใหม่', () => { if (config) { session.result = null; pauseBtn.textContent = '⏸ พัก'; begin(); if (room) pauseBtn.hidden = true; } }, 'ghost', { hidden: '' });

  app.append(header(session.match?.players.length > 1 ? `ตาของ ${session.match.current.name}` : touch ? 'AR ต่อยบล็อก' : 'เต้นเลย!', room ? 'home' : noCam ? 'song' : 'calibrate'), el('main', { class: `play ${touch ? 'touch' : noCam ? 'solo' : 'dance'}${yt ? ' hasyt' : ''}` }, [
    el('div', { class: 'top' }, [hud, el('div', { class: 'progress' }, progress), rivals, unstick, el('div', { class: 'row' }, [start, pauseBtn, againBtn, finishBtn, skelBtn]), panel]),
    el('section', { class: 'main' }, touch ? [stage] : [coach]),
    el('section', { class: 'side' }, [touch || noCam ? null : stage, touch || noCam ? null : match, yt, touch ? null : el('div', { class: 'moves' }, [now, upcoming])]),
    hint,
  ]));

  const dancer = mountNeon(touch ? demo : coach, { pose: touch ? demoPose : coachPose, span: touch ? 3 : 5 });
  const peek = touch ? null : mountNeon(preview, { pose: () => (nextStep ? mirrorPose(nextStep.move.keys[0]) : NEUTRAL), span: 3 });
  const cheer = (good, bad) => { for (const m of [happy, lek, me]) { m.classList.toggle('jump', good); m.classList.toggle('sad', bad); } };

  // ----- spoken cheers for dancing well -----
  let fans = null;
  function praise(good, great, comboNow) {
    const line = fans?.next({ time: performance.now() / 1000, good, great, combo: comboNow });
    if (!line) return;
    say.replaceChildren(el('b', {}, line.th), el('small', {}, line.en));
    say.classList.remove('show'); void say.offsetWidth; say.classList.add('show');
    voice.cheer(line, (words) => { if (!dead) music?.duck?.(0.7 + words.length * 0.07); });
  }

  // ----- music -----
  async function setup() {
    if (song.type === 'beat') {
      music = session.music || createBeat(song.bpm, song.name); session.music = null; start.disabled = false;
      if (room) queueMicrotask(online);
      return;
    }
    panel.append(el('p', {}, 'กำลังโหลดวิดีโอ…'));
    try {
      const yt = await createYouTube(video, song.videoId, { onError: (m) => !dead && showError(m) });
      if (dead) { yt.destroy(); return; }
      music = yt;
      if (room) { panel.textContent = ''; online(); return; }
      tapPanel(); start.disabled = false;
    } catch (err) { if (!dead) showError(err.message); }
  }

  // online: everyone starts together, and the others' scores show while dancing
  function online() {
    if (dead || running || !room.state || room.error) return;
    session.playedRound = room.state.round;
    start.hidden = true;
    begin();
    pauseBtn.hidden = true;
    const scoreboard = () => {
      if (room.error) { queueMicrotask(() => !dead && go('room')); return; }
      if (dead || !room.state) return;
      const others = room.state.players.filter((p) => p.id !== room.me);
      rivals.hidden = !others.length;
      rivals.replaceChildren(...others.map((p) => el('span', {}, `${p.name} ${p.gone ? '(ออก)' : p.points.toLocaleString()}`)));
    };
    offRoom = room.on(scoreboard);
    scoreboard();
  }

  function showError(message) {
    running = false; panel.hidden = false; pauseBtn.hidden = finishBtn.hidden = againBtn.hidden = true;
    start.disabled = true;
    panel.textContent = '';
    panel.append(el('p', { class: 'error' }, message), room
      ? button('ข้ามรอบนี้ (อยู่ในห้องต่อ)', () => { session.skippedRound = room.state.round; room.skip(); go('room'); }, 'pink')
      : button('เลือกเพลงอื่น', () => go('song'), 'pink'));
  }

  function tapPanel() {
    let taps = [];
    const bpm = el('input', { type: 'number', min: '60', max: '200', value: String(song.bpm), step: '0.01', 'aria-label': 'BPM',
      onchange: (e) => { song.bpm = Math.min(200, Math.max(60, Number(e.target.value) || 120)); e.target.value = song.bpm; } });
    const info = el('span', {}, song.pick ? 'กดเริ่มเต้นได้เลย · ถ้าอยากให้โค้ชตรงจังหวะเป๊ะ เล่นวิดีโอแล้วแตะตามจังหวะ 4 ครั้งก่อน'
      : 'เปิดเพลงในวิดีโอ แล้วแตะปุ่มตามจังหวะ 8 ครั้ง');
    const tap = button('👆 Tap BPM', () => {
      if (!music.playing()) { info.textContent = 'กดเล่นวิดีโอก่อน แล้วค่อยเคาะ'; return; }
      const t = music.now();
      if (taps.length && t - taps[taps.length - 1] > 2) taps = [];
      taps.push(t); taps = taps.slice(-16);
      if (taps.length < 4) { info.textContent = `เคาะต่อ… ${taps.length}`; return; }
      // least-squares line through (beat number, tap time): period = slope, offset = intercept
      const rough = (taps[taps.length - 1] - taps[0]) / (taps.length - 1);
      const n = taps.map((x) => Math.round((x - taps[0]) / (song.pick ? 60 / song.bpm : rough)));
      const mn = n.reduce((p, q) => p + q, 0) / n.length, mt = taps.reduce((p, q) => p + q, 0) / taps.length;
      const slope = n.reduce((p, q, k) => p + (q - mn) * (taps[k] - mt), 0) / (n.reduce((p, q) => p + (q - mn) ** 2, 0) || 1);
      // a ready-made song already knows its speed: the taps only say where the beat falls
      if (!song.pick) song.bpm = Math.round(Math.min(200, Math.max(60, 60 / (slope || rough))) * 100) / 100;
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
    if (!music || (!noCam && !camera.isOn())) return;
    sfx.unlock(); voice.unlock();
    fans = voice.createCheer({ name: room ? session.nick : session.match?.current?.name });
    let title = '';
    if (song.type === 'youtube') {
      title = video.querySelector('iframe')?.title || '';
      music.restart(0);
      rememberSong({ videoId: song.videoId, bpm: song.bpm, offset: song.offset, title: title === 'YouTube video player' ? '' : title });
    }
    music.play(); // must run directly inside the tap (iOS)
    const duration = music.duration?.() || Infinity;
    config = makeConfig({ seed: room ? room.state.setup.seed : session.match?.seed, videoId: song.videoId, bpm: song.bpm, offset: song.offset, difficulty: session.difficulty, length: session.length, hardEnd: duration - 1, upperOnly: session.upperOnly });
    if (touch) {
      const t = buildTargets(config);
      timeline = { ...t, keys: t.specs, steps: [] };
      game = createTouchGame(t.specs);
    } else timeline = buildTimeline(config);
    if (!timeline.keys.length) { music.pause(); config = null; showError('เพลงนี้สั้นเกินไปสำหรับเกม'); return; }
    extractor.reset(); // learn the standing position during the countdown
    frames.length = 0; events.length = 0; nextKey = 0; combo = 0; running = true;
    start.hidden = true; pauseBtn.hidden = false; finishBtn.hidden = false; panel.hidden = true;
    if (!logged) { // once per round, also when the song is restarted
      logged = true;
      playlog.played(room ? session.nick : session.match?.current.name || session.names[0],
        `${room ? 'ออนไลน์ · ' : ''}${noCam ? 'เต้นไม่ใช้กล้อง' : touch ? 'AR ต่อยบล็อก' : 'เต้นตามโค้ช'}`,
        song.name || title || song.videoId);
    }
    againBtn.hidden = !yt; stuckSince = 0;
    score.textContent = '0'; comboEl.textContent = '0'; stars.textContent = '☆☆☆☆☆';
    lastLm = performance.now();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
  }

  function pause() { running = false; music?.pause(); pauseBtn.textContent = '▶ เล่นต่อ'; }
  function resume() { if (!noCam) { if (!camera.isOn()) { go('calibrate'); return; } camera.element().play().catch(() => {}); } music.play(); running = true; pauseBtn.textContent = '⏸ พัก'; lastLm = performance.now(); }

  camera.onLost(() => {
    pause(); start.hidden = pauseBtn.hidden = againBtn.hidden = true; panel.hidden = false; panel.textContent = '';
    panel.append(el('p', { class: 'error' }, 'กล้องหยุดทำงาน'), button('📷 เปิดกล้องใหม่', () => go('calibrate'), 'pink'));
  });

  camera.onFrame((lm, captured) => {
    lastSeenLm = lm;
    fit();
    if (touch) {
      if (lm && (lm[11].visibility ?? 1) >= 0.5 && (lm[12].visibility ?? 1) >= 0.5) lastLm = performance.now();
      if (!running || !music.playing()) return;
      const t = music.timeAt(captured) - state().settings.delay;
      for (const hit of game.update(lm, camera.aspect(), t)) record(hit);
      return;
    }
    const pose = extractor.extract(lm, camera.aspect(), running && music.now() < timeline.start - 0.4);
    if (pose) lastLm = performance.now();
    const t = running && music?.playing() ? music.timeAt(captured) - state().settings.delay : null;
    const tint = feedback(pose, t);
    if (state().settings.skeleton) camera.drawSkeleton(skel, lm, tint);
    else skel.getContext('2d').clearRect(0, 0, skel.width, skel.height);
    if (t === null) return;
    frames.push({ t, pose });
    if (frames.length > 6000) frames.shift();
  });

  // Live "am I doing it right?": compare this frame with the beat being danced now.
  let level = 0;
  function feedback(pose, t) {
    const key = t === null ? null : timeline.keys.find((k) => k.time > t - 0.35);
    if (!key || key.time - t > 1.2) { match.hidden = true; stage.classList.remove('good', 'near'); level = 0; return null; }
    const visible = visibleFor({ pose }, key.use);
    const acc = visible ? accuracy(pose, key.pose, key.use, key.main) : 0;
    level += (acc - level) * 0.5;
    const good = level >= 0.72, near = !good && level >= 0.4;
    match.hidden = false;
    match.querySelector('b').textContent = !visible ? '↔ ถอยออกให้เห็นทั้งตัว' : good ? '✅ ใช่เลย!' : near ? '🟡 ใกล้แล้ว' : '👀 ทำตามโค้ช';
    match.querySelector('u').style.width = `${Math.round(level * 100)}%`;
    stage.classList.toggle('good', good); stage.classList.toggle('near', near);
    return good ? '#35f29a' : near ? '#ffd23f' : null;
  }

  // AR mode: the little figure shows the action for the next block
  const DEMO = {
    punchL: { uaL: 85, faL: 140 }, punchR: { uaR: 85, faR: 140 }, punchBoth: { uaL: 85, faL: 140, uaR: 85, faR: 140 },
    stepL: { moveX: 0.6, thL: 24, shL: 18 }, stepR: { moveX: -0.6, thR: 24, shR: 18 },
    jump: { jump: 0.22, uaL: 60, faL: 60, uaR: 60, faR: 60 }, duck: { crouch: 0.3, thL: 32, shL: -6, thR: 32, shR: -6 },
    up: { uaL: 165, faL: 175, uaR: 165, faR: 175 },
    clap: { uaL: 30, faL: -100, uaR: 30, faR: -100 },
    kickL: { thL: 60, shL: 45 }, kickR: { thR: 60, shR: 45 },
  };
  function demoPose() {
    if (!timeline || !music) return NEUTRAL;
    const t = music.now();
    const key = timeline.keys.find((k) => k.time > t - 0.2);
    const type = key && (game?.active().find((q) => q.index === key.index)?.type ?? key.type); // a kick may have become a punch
    // step into the pose just before the block arrives, and back to standing after it
    const k = key ? Math.max(0, Math.min(1, (0.55 - (key.time - t)) / 0.3)) : 0;
    return mirrorPose(lerpPose(NEUTRAL, { ...NEUTRAL, ...(key ? DEMO[type] : {}) }, k));
  }

  function coachPose() {
    if (!timeline || !music) return NEUTRAL;
    const t = music.now();
    let i = timeline.keys.findIndex((k) => k.time > t);
    if (i < 0) i = timeline.keys.length;
    const nextK = timeline.keys[i], prev = timeline.keys[i - 1];
    const lead = Math.min(0.26, timeline.gap * 0.4);
    let pose = prev ? prev.pose : NEUTRAL;
    if (nextK && nextK.time - t < lead) pose = lerpPose(pose, nextK.pose, 1 - (nextK.time - t) / lead);
    // a jump is a quick up-and-down around its beat, not a float until the next pose
    let hop = 0;
    for (const k of [prev, nextK]) {
      const d = k ? Math.abs(t - k.time) : 1;
      if (k?.pose.jump && d < 0.32) hop = Math.max(hop, k.pose.jump * 1.2 * Math.cos(d / 0.32 * Math.PI / 2));
    }
    const beat = (t - config.offset) * config.bpm / 60;
    const bounce = Math.abs(Math.sin(beat * Math.PI)) * 0.1;
    const sway = (pose.sway || 0) + Math.sin(beat * Math.PI) * 0.55;
    // poses that do not say where to stand are danced on a stroll across the floor, with little hops
    const free = Math.max(0, 1 - Math.abs(pose.moveX || 0) * 3);
    const moveX = (pose.moveX || 0) + Math.sin(beat * Math.PI / 8) * 0.45 * free;
    const skip = hop || pose.jump ? 0 : Math.max(0, Math.sin(beat * Math.PI)) * 0.05 * free;
    // feet lift in turn while walking
    const stride = Math.sin(beat * Math.PI), lift = pose.thL > 8 || pose.thR > 8 || hop ? 0 : 20 * free;
    return mirrorPose({ ...pose, sway, moveX, jump: hop || skip, crouch: (pose.crouch || 0) + (hop ? 0 : bounce),
      thL: pose.thL + Math.max(0, stride) * lift, thR: pose.thR + Math.max(0, -stride) * lift });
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
    raf = requestAnimationFrame(tick); // booked first: one bad frame must never stop the game
    const t = music.now();
    stuckSince = running && (!music.playing() || music.audible?.() === false) ? stuckSince || performance.now() : 0;
    unstick.hidden = !(stuckSince && performance.now() - stuckSince > (yt ? 3500 : 1500));
    if (touch) {
      if (running) {
        for (const miss of game.expire(t - state().settings.delay - 0.35)) record(miss);
      }
      layer.draw(running ? game.active() : [], lastSeenLm, t - state().settings.delay, (t - config.offset) * config.bpm / 60);
    }
    const found = timeline.steps.findIndex((s) => t < s.end - timeline.gap * 0.5);
    const idx = found < 0 ? timeline.steps.length : found;
    if (!touch && idx !== shown) {
      shown = idx;
      now.replaceChildren(...label(timeline.steps[idx], 'ท่านี้'));
      next.replaceChildren(...label(timeline.steps[idx + 1], 'ท่าต่อไป'));
      nextStep = timeline.steps[idx + 1] || null;
    }
    const left = timeline.start - t;
    count.textContent = running && left > 0 && left <= 3.2 ? String(Math.ceil(left - 0.2) || 'GO!') : '';
    if (running && left > 3.2) count.textContent = 'เตรียมตัว!';
    const coming = !touch && running ? timeline.steps.find((q) => q.start > t) : null;
    beatbar.hidden = !coming || left > 3.2;
    if (!beatbar.hidden) {
      const span = Math.min(coming.start - (timeline.steps[coming.index - 1]?.start ?? coming.start - timeline.gap), 4);
      const wait = coming.start - t, soon = wait <= 60 / config.bpm;
      beatbar.classList.toggle('soon', soon);
      beatbar.querySelector('b').textContent = `${soon ? 'เปลี่ยน!' : 'เตรียม'} ${coming.move.icon} ${coming.move.th}`;
      beatbar.querySelector('u').style.width = `${Math.round(Math.max(0, Math.min(1, 1 - wait / span)) * 100)}%`;
    }
    if (room && running && t >= timeline.start) againBtn.hidden = true;
    progress.style.width = `${Math.max(0, Math.min(1, (t - timeline.start) / (timeline.end - timeline.start))) * 100}%`;
    warn.hidden = noCam || !(running && performance.now() - lastLm > 1000);

    while (!touch && !noCam && running && nextKey < timeline.keys.length && t - state().settings.delay > timeline.keys[nextKey].time + LATE + 0.15) {
      judge(timeline.keys[nextKey], timeline.keys[nextKey - 1]); nextKey++;
    }
    if (running && ((noCam ? t > timeline.end + 0.5 : touch ? t > timeline.end + 0.5 && !game.left : nextKey >= timeline.keys.length) || music.ended())) { cancelAnimationFrame(raf); finish(); }
  }

  function record(e) {
    events.push(e);
    const s = summarizeTouch(events);
    score.textContent = s.points.toLocaleString();
    room?.points(s.points);
    stars.textContent = '★'.repeat(starsNow(s)) + '☆'.repeat(5 - starsNow(s));
    comboEl.textContent = s.combo;
    layer.burst(e);
    if (e.hit) music.duck?.();
    if (e.hit) sfx.play(e.type === 'clap' ? 'clap' : e.type.startsWith('step') || e.type === 'jump' ? 'swipe' : 'hit');
    cheer(e.hit, !e.hit);
    praise(e.hit, false, s.combo);
    const milestone = e.hit ? MILESTONES[s.combo] : null;
    if (!milestone) return;
    pop.replaceChildren(el('b', {}, milestone));
    pop.classList.remove('show'); void pop.offsetWidth; pop.classList.add('show');
    confetti(stage, 40);
  }
  // live stars follow the hit rate so far; the result screen still needs enough of the round played
  const starsNow = (s) => (events.length < 3 ? 0 : starsFor(s.percent));

  function judge(key, prevKey) {
    const e = scoreKey(frames, key, prevKey);
    events.push(e);
    const s = summarize(events);
    score.textContent = s.points.toLocaleString();
    room?.points(s.points);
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
    cheer(e.score >= 0.68, e.score < 0.3);
    praise(e.score >= 0.68, e.score >= 0.85, s.combo);
    if (milestone) confetti(coach, 40);
  }

  function finish() {
    if (!config || session.result?.config?.matchId === config.matchId) return;
    running = false;
    if (noCam) { session.result = { config, noCam: true }; go('result'); return; }
    const t = music.now();
    const songKey = `${song.key}${touch ? ':touch' : ''}:${config.difficulty}:${session.length}${!touch && config.upperOnly ? ':half' : ''}`;
    if (touch) {
      for (const miss of game.expire(t)) events.push(miss);
      const done = new Set(events.map((e) => e.index));
      if (!music.ended()) for (const k of timeline.keys) if (!done.has(k.index)) events.push({ score: 0, timing: 0, hit: false, lost: false, unplayed: true });
      conclude({ config, touch: true, summary: summarizeTouch(events), songKey });
      return;
    }
    while (nextKey < timeline.keys.length && timeline.keys[nextKey].time + LATE < t) { judge(timeline.keys[nextKey], timeline.keys[nextKey - 1]); nextKey++; }
    // stopping early counts the unplayed beats as misses, so it cannot inflate the score;
    // beats the video itself cut off are not the dancer's fault and are dropped
    for (; !music.ended() && nextKey < timeline.keys.length; nextKey++) events.push({ moveIndex: nextKey, accuracy: 0, timing: 0, completion: 0, score: 0, coverage: 0, skipped: false, lost: false, unplayed: true });
    conclude({ config, summary: summarize(events), songKey });
  }

  function conclude(result) {
    session.result = result;
    // only players who typed a name appear in the ranking
    const named = room ? session.nick : session.match?.current.name;
    if (result.summary.valid && named && !/^ผู้เล่น \d$/.test(named)) {
      playlog.scored(named, touch ? 'AR ต่อยบล็อก' : 'เต้นตามโค้ช', song.name || song.videoId, result.config.matchId, result.summary);
    }
    if (!room) { go('result'); return; }
    claimReward(result.config.matchId, result.songKey, result.summary);
    account.sync();
    room.final(result.summary);
    go('room');
  }

  const hidden = () => { if (document.hidden && running && !room) pause(); };
  document.addEventListener('visibilitychange', hidden);
  setup();

  return () => {
    dead = true; running = false; cancelAnimationFrame(raf);
    document.removeEventListener('visibilitychange', hidden);
    camera.onFrame(null); camera.onLost(null); offRoom?.();
    music?.destroy(); dancer?.destroy(); peek?.destroy();
  };
}
