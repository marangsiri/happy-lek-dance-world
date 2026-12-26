// The final announcement (same device or online room): drum roll, then winner, trophy and fanfare.
import { el, button, confetti } from '../ui.js';
import * as sfx from '../music/sfx.js';

const PRIZE = ['trophy', 'medal', 'gift', 'star-blue'];

export function podiumScreen({ app, session, go }, header) {
  const match = session.match;
  if (!match?.done) { queueMicrotask(() => go('song')); return null; }
  return showPodium(app, header('ประกาศผล'), match.ranking(), () => [
    button('🔁 แข่งอีกรอบ', () => { session.match = null; go('calibrate'); }, 'gold'),
    button('🎵 เปลี่ยนเพลง / ผู้เล่น', () => go('song'), 'pink'),
    button('🏠 หน้าแรก', () => go('home'), 'blue'),
  ]);
}

/** Draws the announcement into app; returns a function that cancels it. */
export function showPodium(app, head, rank, actions) {
  const winners = rank.filter((p) => p.place === 1);
  const judged = winners[0]?.summary.valid && winners[0].summary.percent > 0;
  const title = !judged ? 'รอบนี้ยังไม่มีคะแนนพอจะตัดสิน' : winners.length > 1 ? `🤝 เสมอกัน! ${winners.map((p) => p.name).join(' กับ ')}` : `👑 ผู้ชนะคือ ${winners[0].name}!`;
  const board = el('main', { class: 'podiumscreen' }, [
    judged ? el('img', { src: 'assets/rewards/trophy.webp', alt: 'ถ้วยรางวัล', class: 'bigcup' }) : null,
    el('h2', { class: 'bigword' }, title),
    el('ol', { class: 'ranks' }, rank.map((p) => el('li', { class: p.place === 1 && judged ? 'first' : '' }, [
      el('b', {}, `อันดับ ${p.place}`),
      el('img', { src: `assets/rewards/${PRIZE[p.place - 1]}.webp`, alt: '' }),
      el('span', {}, p.name),
      el('em', {}, p.summary.valid ? `${p.summary.points.toLocaleString()} คะแนน · ${p.summary.percent}%` : 'กล้องเก็บข้อมูลไม่พอ'),
    ]))),
    el('div', { class: 'row' }, actions()),
  ]);

  const wait = el('main', { class: 'announce', role: 'status' }, [el('img', { src: 'assets/rewards/trophy.webp', alt: '' }), el('h2', { class: 'bigword' }, 'ผู้ชนะคือ…')]);
  app.append(head, wait);
  sfx.play('drumroll');
  const timer = setTimeout(() => {
    wait.replaceWith(board);
    sfx.play(judged ? 'fanfare' : 'cheer');
    if (judged) confetti(app, 160);
  }, 1900);
  return () => clearTimeout(timer);
}
