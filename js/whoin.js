// The green "who is here" button in the corner, its list of nicknames, and a hello for newcomers.
import { el } from './ui.js';

const count = el('b', {}, '0');
const list = el('ul', { hidden: '' });
const hello = el('p', { class: 'hello', role: 'status', hidden: '' });
const btn = el('button', { type: 'button', 'aria-expanded': 'false', 'aria-label': 'ใครออนไลน์',
  onclick: () => { list.hidden = !list.hidden; btn.setAttribute('aria-expanded', String(!list.hidden)); } }, [el('i'), 'ออนไลน์ ', count, ' คน']);
const box = el('div', { class: 'whoin', hidden: '' }, [hello, list, btn]);
let before = null, timer = 0;

/** who: [[nickname, isPlaying], ...] */
export function show(who) {
  if (!box.isConnected) document.body.append(box);
  box.hidden = !who.length;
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
