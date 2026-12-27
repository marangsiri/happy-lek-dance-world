// The teacher's window inside the game: who played on which day. The code is checked by the Apps Script,
// never here, and no names reach the page before it is accepted.
import { el } from './ui.js';
import * as playlog from './playlog.js';

const ERRORS = { code: 'รหัสไม่ถูกต้อง', locked: 'ใส่รหัสผิดหลายครั้ง รอ 10 นาทีแล้วลองใหม่', off: 'ยังไม่ได้ตั้งรหัสครู',
  old: 'ระบบหลังบ้านยังเป็นรุ่นเก่า ต้องกด Deploy ก่อน', net: 'โหลดไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่' };
let code = '', day = '', timer = 0, asked = 0;
try { code = sessionStorage.getItem('hlDance.code') || ''; } catch { /* private mode */ }
const keep = (v) => { code = v; try { sessionStorage.setItem('hlDance.code', v); } catch { /* private mode */ } };

const input = el('input', { type: 'password', inputmode: 'numeric', autocomplete: 'off', maxlength: '20', placeholder: 'รหัสครู', 'aria-label': 'รหัสครู' });
const msg = el('p', { role: 'status' });
const gate = el('form', { onsubmit: (e) => { e.preventDefault(); if (input.value) load(input.value.trim()); } }, [input, el('button', { type: 'submit' }, 'เข้าดู')]);
const date = el('input', { type: 'date', 'aria-label': 'เลือกวันที่', onchange: () => { day = date.value; load(code); } });
const body = el('div');
const panel = el('div', { hidden: '' }, [
  el('p', {}, ['📅 เลือกวันที่ ', date, el('button', { type: 'button', onclick: () => { day = ''; load(code); } }, 'วันนี้'),
    el('button', { type: 'button', onclick: () => { keep(''); lock(); } }, 'ออกจากแอดมิน')]),
  body,
]);
const win = el('dialog', { class: 'board admin' }, [el('h2', {}, '🔐 หน้าแอดมิน (ครู)'), gate, msg, panel,
  el('button', { type: 'button', class: 'shut', onclick: () => win.close() }, 'ปิด')]);
win.addEventListener('close', () => clearInterval(timer));

function lock() { asked++; panel.hidden = true; gate.hidden = false; body.replaceChildren(); input.value = ''; msg.textContent = ''; day = ''; }

const table = (head, rows, pick) => el('table', {}, [
  el('tr', {}, head.map((h) => el('th', {}, h))),
  ...(rows.length ? rows.map((r) => el('tr', pick ? { class: 'day', tabindex: '0', onclick: () => pick(r),
    onkeydown: (e) => { if (e.key === 'Enter') pick(r); } } : {}, r.map((v) => el('td', {}, v instanceof Node ? v : String(v)))))
    : [el('tr', {}, el('td', { colspan: String(head.length) }, 'ยังไม่มี'))]),
]);
const ranked = (list) => list.map((p, i) => [['🥇', '🥈', '🥉'][i] || i + 1, p[0], Number(p[1]).toLocaleString(), p[2], p[3]]);
const HEAD = ['อันดับ', 'ชื่อ', 'คะแนนสะสม', 'ดีที่สุด %', 'รอบ'];

function show(d) {
  if (document.activeElement !== date) date.value = d.day;
  const card = (label, v) => el('div', {}, [label, el('b', {}, String(v))]);
  body.replaceChildren(
    el('div', { class: 'cards' }, [card('คนในวันที่เลือก', d.count.people), card('จำนวนรอบ', d.count.plays), card('🟢 ออนไลน์ตอนนี้', d.online.length), card('คนทั้งหมด', d.total.people)]),
    el('h3', {}, 'ใครมาเล่นบ้าง'), table(['เวลา', 'ชื่อ', 'เกม', 'เพลง'], d.rows),
    el('h3', {}, '📊 แต่ละวันมีกี่คน (แตะเพื่อดูรายชื่อ)'), table(['วันที่', 'จำนวนคน', 'จำนวนรอบ'], d.days, (r) => { day = r[0]; load(code); win.scrollTop = 0; }),
    el('h3', {}, '🏅 ผู้เล่นยอดเยี่ยมของวันที่เลือก'), table(HEAD, ranked(d.best)),
    el('h3', {}, '🏆 ผู้เล่นยอดเยี่ยมตลอดกาล'), table(HEAD, ranked(d.champs)),
    el('h3', {}, '🟢 ใครกำลังออนไลน์'), table(['ชื่อ', 'กำลังทำอะไร', 'เข้ามา (นาที)'], d.online),
    ...(d.accounts ? [el('h3', {}, '🔑 ผู้เล่นที่ตั้งรหัส (กดรีเซ็ตเมื่อลืมรหัส)'),
      table(['ชื่อ', 'สถานะ', 'เข้าล่าสุด', ''], d.accounts.map(([name, status, last]) => [name, status, last,
        el('button', { type: 'button', onclick: () => {
          if (confirm(`รีเซ็ตรหัสของ “${name}” ?\nเจ้าของชื่อต้องตั้งรหัสใหม่ คะแนนยังอยู่`)) load(code, false, name);
        } }, 'รีเซ็ตรหัส')]))] : []),
  );
}

async function load(withCode, quiet, reset) {
  const mine = ++asked;
  if (!quiet) msg.textContent = 'กำลังโหลด…';
  const d = await playlog.admin(withCode, day, reset);
  if (mine !== asked) return; // a newer request (or leaving) has taken over
  if (!d.ok) {
    if (d.error === 'code' || d.error === 'locked') { keep(''); lock(); }
    msg.textContent = ERRORS[d.error] || ERRORS.net;
    return;
  }
  keep(withCode); msg.textContent = reset ? `รีเซ็ตรหัสของ ${reset} แล้ว` : ''; input.value = '';
  gate.hidden = true; panel.hidden = false; show(d);
}

export function openAdmin() {
  if (!win.isConnected) document.body.append(win);
  win.showModal();
  clearInterval(timer);
  timer = setInterval(() => { if (code && !panel.hidden && !document.hidden) load(code, true); }, 60000);
  if (code) load(code); else { lock(); input.focus(); }
}
