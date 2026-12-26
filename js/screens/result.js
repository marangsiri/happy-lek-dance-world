import { el, button, confetti, dancerImg } from '../ui.js';
import { state, claimReward, levelFor } from '../economy/store.js';

export function resultScreen({ app, session, go }, header) {
  const r = session.result;
  if (!r) { queueMicrotask(() => go('menu')); return null; }
  const s = r.summary;
  const reward = claimReward(r.config.matchId, r.songKey, s);
  const win = s.stars >= 3;

  const viewer = el('div', { class: 'viewer podium' }, dancerImg(state().character, win ? 'win' : s.stars ? 'ok' : 'rest'));
  const stat = (name, value) => el('div', {}, [el('small', {}, name), el('b', {}, value)]);
  const lv = levelFor(state().xp);
  const title = !s.valid ? 'ยังเก็บข้อมูลได้ไม่พอ' : s.stars === 5 ? 'DANCE SUPERSTAR!' : win ? 'AWESOME!' : s.stars ? 'GOOD JOB!' : 'KEEP GOING!';

  app.append(header('ผลการเต้น'), el('main', { class: 'result' }, [
    el('section', {}, [viewer, win ? el('img', { src: 'assets/rewards/chest.webp', class: 'prize', alt: '' }) : null]),
    el('section', {}, [
      el('h2', { class: 'bigword' }, title),
      el('div', { class: 'bigstars', 'aria-label': `${s.stars} ดาว` }, [1, 2, 3, 4, 5].map((i) => el('img', { src: 'assets/rewards/star-gold.webp', alt: '', class: i <= s.stars ? 'on' : '', style: `animation-delay:${i * 0.15}s` }))),
      s.valid ? null : el('p', { class: 'error' }, s.played < 0.6 ? 'จบเพลงก่อนกำหนด ต้องเต้นอย่างน้อย 60% ของรอบจึงจะได้ดาวและรางวัล' : `กล้องเห็นตัวเพียง ${Math.round(s.tracked * 100)}% ของรอบ (ต้อง 60%) รอบนี้จึงยังไม่ได้ดาวและรางวัล`),
      el('div', { class: 'stats' }, [
        stat('คะแนนรวม', s.points.toLocaleString()), stat('เปอร์เซ็นต์', `${s.percent}%`),
        stat('Pose Accuracy', `${s.accuracy}%`), stat('Timing', `${s.timing}%`),
        stat('Highest Combo', s.maxCombo), stat('Personal Best', `${reward.best}%${reward.newBest ? ' 🎉 ใหม่' : ''}`),
        stat('XP', `+${reward.xp} (Lv.${lv.level})`), stat('Dance Coins', `+${reward.dc} DC`),
      ]),
      reward.bonuses.length ? el('p', {}, reward.bonuses.join(' · ')) : null,
      el('div', { class: 'row' }, [
        button('🔁 เต้นอีกรอบ', () => { session.result = null; go('calibrate'); }, 'gold'),
        button('🎵 เปลี่ยนเพลง', () => { session.result = null; go('song'); }, 'pink'),
        button('🏠 เมนู', () => go('menu'), 'blue'),
      ]),
    ]),
  ]));
  if (win) confetti(app, 90);
  return null;
}
