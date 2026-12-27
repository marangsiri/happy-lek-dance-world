// The corner buttons: the trophy (ranking) and the green "who is here" button with a hello for newcomers.
import { el } from './ui.js';
import * as playlog from './playlog.js';
import { openAdmin } from './admin.js';

const count = el('b', {}, '0');
const list = el('ul', { hidden: '' });
const hello = el('p', { class: 'hello', role: 'status', hidden: '' });
const btn = el('button', { type: 'button', 'aria-expanded': 'false', 'aria-label': 'ใครออนไลน์',
  onclick: () => { list.hidden = !list.hidden; btn.setAttribute('aria-expanded', String(!list.hidden)); } }, [el('i'), 'ออนไลน์ ', count, ' คน']);
const box = el('div', { class: 'whoin', hidden: '' }, [hello, list, btn]);

// ----- the ranking, open to everyone -----
const rows = el('ol');
const note = el('p', {});
let data = null, tab = 'all';
const tabs = [['all', 'ตลอดกาล'], ['today', 'วันนี้']].map(([id, label]) =>
  el('button', { type: 'button', 'data-tab': id, onclick: () => { tab = id; draw(); } }, label));
const win = el('dialog', { class: 'board' }, [
  el('h2', {}, '🏆 อันดับผู้เล่น'), el('div', {}, tabs), note, rows,
  el('p', { class: 'small' }, 'ลงชื่อก่อนเล่น และเล่นด้วยกล้องจนจบ จึงจะติดอันดับ'),
  el('button', { type: 'button', onclick: () => win.close() }, 'ปิด'),
]);
function draw() {
  for (const t of tabs) t.setAttribute('aria-pressed', String(t.dataset.tab === tab));
  const list = data?.[tab] || [];
  note.textContent = !data ? 'โหลดอันดับไม่ได้ ลองใหม่อีกครั้ง' : list.length ? '' : 'ยังไม่มีคะแนน มาเป็นคนแรกกัน';
  rows.replaceChildren(...list.map(([name, points, best, rounds], i) => el('li', {}, [
    el('b', {}, ['🥇', '🥈', '🥉'][i] || String(i + 1)), el('span', {}, name),
    el('em', {}, `${Number(points).toLocaleString()} คะแนน`), el('small', {}, `ดีที่สุด ${best}% · ${rounds} รอบ`)])));
}
const cup = el('button', { type: 'button', class: 'rankbtn', 'aria-label': 'อันดับผู้เล่น', onclick: async () => {
  if (!win.isConnected) document.body.append(win);
  data = null; draw(); note.textContent = 'กำลังโหลด…'; win.showModal();
  data = await playlog.board(); draw();
} }, '🏆 อันดับ');
box.insertBefore(cup, btn);
box.insertBefore(el('button', { type: 'button', class: 'admbtn', onclick: openAdmin }, '🔐 แอดมิน'), cup);
let before = null, timer = 0;

/** who: [[nickname, isPlaying], ...] */
export function show(who) {
  if (!box.isConnected) document.body.append(box);
  box.hidden = false;
  btn.hidden = !who.length;
  count.textContent = String(who.length);
  list.replaceChildren(...who.map(([name, playing]) => el('li', {}, [el('i'), `${name}${playing ? ' · กำลังเล่น' : ''}`])));
  const names = who.map(([name]) => name);
  if (before) {
    const rest = [...before];
    const fresh = names.filter((n) => { const i = rest.indexOf(n); if (i < 0) return true; rest.splice(i, 1); return false; })
      .filter((n) => n !== 'ยังไม่ลงชื่อ');
    if (fresh.length) {
      hello.textContent = `👋 Welcome! ${fresh.slice(0, 3).join(', ')} เข้ามาแล้ว`;
      hello.hidden = false; clearTimeout(timer); timer = setTimeout(() => { hello.hidden = true; }, 5000);
    }
  }
  before = names;
}
