import { el, button, confetti, dancerImg } from '../ui.js';
import { state, claimReward, levelFor } from '../economy/store.js';
import * as sfx from '../music/sfx.js';
import * as account from '../account.js';

export function resultScreen({ app, session, go }, header) {
  const r = session.result;
  if (!r) { queueMicrotask(() => go('home')); return null; }
  const again = () => { session.result = null; session.match = null; go('calibrate'); };
  const actions = () => el('div', { class: 'row' }, [
    button('🔁 เต้นอีกรอบ', again, 'gold'),
    button('🎵 เปลี่ยนเพลง', () => { session.result = null; go('song'); }, 'pink'),
    button('🏠 หน้าแรก', () => go('home'), 'blue'),
  ]);
  if (r.noCam) {
    app.append(header('เต้นจบแล้ว'), el('main', { class: 'result' }, [
      el('section', {}, [el('div', { class: 'viewer podium' }, dancerImg(state().character, 'win'))]),
      el('section', {}, [el('h2', { class: 'bigword' }, 'เก่งมาก!'), el('p', {}, 'อยากได้ดาวและคะแนน ลองเปิดกล้องในรอบหน้านะ'), actions()]),
    ]));
    confetti(app, 90);
    return null;
  }
  const s = r.summary;
  const match = session.match;
  const many = !!match && match.players.length > 1;
  // each finished turn is recorded once, even if this screen is drawn again
  if (match && !r.recorded) { r.recorded = true; r.name = match.current?.name; match.record(s); }
  const reward = claimReward(r.config.matchId, r.songKey, s);
  account.sync();
  const win = s.stars >= 3;

  const viewer = el('div', { class: 'viewer podium' }, dancerImg(state().character, win ? 'win' : s.stars ? 'ok' : 'rest'));
  const stat = (name, value) => el('div', {}, [el('small', {}, name), el('b', {}, value)]);
  const lv = levelFor(state().xp);
  const title = !s.valid ? 'ยังเก็บข้อมูลได้ไม่พอ' : s.stars === 5 ? 'DANCE SUPERSTAR!' : win ? 'AWESOME!' : s.stars ? 'GOOD JOB!' : 'KEEP GOING!';

  const cup = !s.valid ? null : s.stars >= 4 ? ['trophy', 'ถ้วยแชมป์'] : s.stars === 3 ? ['medal', 'เหรียญคนเก่ง'] : s.stars ? ['gift', 'รางวัลความพยายาม'] : null;
  const board = el('main', { class: 'result' }, [
    el('section', {}, [viewer, cup ? el('figure', { class: 'cup' }, [el('img', { src: `assets/rewards/${cup[0]}.webp`, alt: '' }), el('figcaption', {}, cup[1])]) : null]),
    el('section', {}, [
      many ? el('h2', { class: 'ribbon' }, r.name) : null,
      el('h2', { class: 'bigword' }, title),
      el('div', { class: 'bigstars', 'aria-label': `${s.stars} ดาว` }, [1, 2, 3, 4, 5].map((i) => el('img', { src: 'assets/rewards/star-gold.webp', alt: '', class: i <= s.stars ? 'on' : '', style: `animation-delay:${i * 0.15}s` }))),
      s.valid ? null : el('p', { class: 'error' }, s.played < 0.6 ? 'จบเพลงก่อนกำหนด ต้องเต้นอย่างน้อย 60% ของรอบจึงจะได้ดาวและรางวัล' : `กล้องเห็นตัวเพียง ${Math.round(s.tracked * 100)}% ของรอบ (ต้อง 60%) รอบนี้จึงยังไม่ได้ดาวและรางวัล`),
      el('div', { class: 'stats' }, [
        stat('คะแนนรวม', s.points.toLocaleString()), stat('เปอร์เซ็นต์', `${s.percent}%`),
        stat(r.touch ? 'แตะโดน' : 'Pose Accuracy', `${s.accuracy}%`), stat('Timing', `${s.timing}%`),
        stat('Highest Combo', s.maxCombo), stat('Personal Best', `${reward.best}%${reward.newBest ? ' 🎉 ใหม่' : ''}`),
        stat('XP', `+${reward.xp} (Lv.${lv.level})`), stat('Dance Coins', `+${reward.dc} DC`),
      ]),
      reward.bonuses.length ? el('p', {}, reward.bonuses.join(' · ')) : null,
      !many ? actions() : el('div', { class: 'row' }, match.done
        ? [button('🏆 ประกาศผู้ชนะ', () => { session.result = null; go('podium'); }, 'gold big')]
        : [button(`▶ ถึงตา ${match.current.name}`, () => { session.result = null; go('calibrate'); }, 'gold big')]),
    ]),
  ]);

  // the big announcement: drum roll first, then the result with its sound
  const wait = el('main', { class: 'announce', role: 'status' }, [el('img', { src: 'assets/rewards/trophy.webp', alt: '' }), el('h2', { class: 'bigword' }, 'ขอประกาศผล…')]);
  app.append(header('ผลการเต้น'), wait);
  sfx.play('drumroll');
  const timer = setTimeout(() => {
    wait.replaceWith(board);
    sfx.play(win ? 'fanfare' : 'cheer');
    if (s.stars) confetti(app, win ? 140 : 50);
  }, 1900);
  return () => clearTimeout(timer);
}
