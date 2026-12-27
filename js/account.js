// Sign in with a nickname and a 4-digit PIN, so a player keeps their score, rank and coins on any device.
// The PIN is checked by the Apps Script; this page keeps only a ticket, never the PIN.
import { el, button } from './ui.js';
import * as playlog from './playlog.js';
import { progress, adopt, restoreGuest } from './economy/store.js';

const ERRORS = {
  wrong: 'รหัสไม่ตรงกับชื่อนี้ ใช้รหัสเดิม หรือเปลี่ยนชื่อ', taken: 'ชื่อนี้มีคนใช้แล้ว ใช้รหัสเดิม หรือเปลี่ยนชื่อ',
  locked: 'ใส่รหัสผิดหลายครั้ง ชื่อนี้ถูกล็อกชั่วคราว รอ 10 นาที หรือบอกคุณครู',
  name: 'ใช้ชื่อนี้ไม่ได้ ลองชื่ออื่น', pin: 'รหัสต้องเป็นตัวเลข 4 หลัก', out: 'ต้องเข้าสู่ระบบใหม่', old: 'ระบบจำผู้เล่นยังไม่เปิดใช้ บอกคุณครูให้กด Deploy', net: 'ติดต่อระบบไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่',
};

let changed = () => {};
/** Called after signing in or out, so the screen behind can redraw. */
export const onChange = (fn) => { changed = fn; };

const name = el('input', { type: 'text', maxlength: '14', autocomplete: 'off', placeholder: 'ชื่อเล่น', 'aria-label': 'ชื่อเล่นของคุณ' });
const pin = el('input', { type: 'password', inputmode: 'numeric', maxlength: '4', autocomplete: 'off', placeholder: 'รหัส 4 หลัก', 'aria-label': 'รหัส 4 หลัก' });
const msg = el('p', { role: 'status' });
const body = el('div');
const title = el('h2');
const win = el('dialog', { class: 'board account' }, [title, body, msg,
  el('button', { type: 'button', class: 'shut', onclick: () => win.close() }, 'ปิด')]);

let busy = false, friend = null; // friend: called back with the name when player 2-4 signs in
async function send() {
  if (busy) return;
  if (!name.value.trim()) { msg.textContent = 'ใส่ชื่อเล่นก่อนนะ'; return; }
  if (!/^\d{4}$/.test(pin.value)) { msg.textContent = ERRORS.pin; return; }
  busy = true; msg.textContent = 'กำลังตรวจ…';
  const body = { name: name.value.trim(), pin: pin.value, save: friend ? {} : progress() };
  // one button: a known name signs in, a new (or reset) name is created with this PIN
  let d = await playlog.account('login', body), made = false;
  if (d.error === 'none' || d.error === 'reset') { d = await playlog.account('register', body); made = d.ok; }
  busy = false;
  if (!d.ok) { msg.textContent = ERRORS[d.error] || ERRORS.net; return; }
  pin.value = '';
  if (friend) { playlog.addFriend(d); friend(d.name); win.close(); return; }
  playlog.setMe(d); adopt(d.save, true);
  msg.textContent = made ? '✅ ตั้งรหัสแล้ว จำชื่อกับรหัสไว้ใช้ครั้งหน้านะ' : '✅ จำได้แล้ว ยินดีต้อนรับกลับมา';
  profile(d); changed();
}

const gate = el('form', { onsubmit: (e) => { e.preventDefault(); send(); } }, [
  el('p', {}, 'มาครั้งแรก ตั้งชื่อเล่นกับรหัส 4 หลัก ครั้งต่อไปใช้เครื่องไหนก็ได้ ใส่ชื่อและรหัสเดิม คะแนน อันดับ และเหรียญจะตามมา'),
  name, pin,
  button('▶ เข้าเล่น', () => send(), 'gold'),
  el('p', { class: 'small' }, '⚠ อย่าใช้รหัสบัตร ATM รหัสโทรศัพท์ หรือรหัสสำคัญอื่น · ลืมรหัสให้บอกคุณครู · ไม่ตั้งรหัสก็เล่นได้ตามปกติ'),
]);

async function signOut() {
  msg.textContent = 'กำลังบันทึก…';
  await sync(); // anything earned just now goes to the account before the device forgets it
  playlog.forgetFriends(); playlog.setMe(null); restoreGuest(); msg.textContent = ''; name.value = pin.value = '';
  body.replaceChildren(gate); changed();
}

function profile(d) {
  const m = playlog.me(), s = d?.stats;
  const card = (label, v) => el('div', {}, [label, el('b', {}, String(v))]);
  body.replaceChildren(...[
    el('h3', {}, `สวัสดี ${m.name}`),
    s ? el('div', { class: 'cards' }, [card('อันดับ', s.rank || '—'), card('คะแนนสะสม', s.points.toLocaleString()), card('ดีที่สุด', `${s.best}%`), card('เล่นแล้ว (รอบ)', s.plays)]) : null,
    s?.recent.length ? el('table', {}, [el('tr', {}, ['วันที่', 'เพลง', 'คะแนน', '%'].map((h) => el('th', {}, h))),
      ...s.recent.map(([day, , song, points, percent]) => el('tr', {}, [day, song, points.toLocaleString(), percent].map((v) => el('td', {}, String(v)))))]) : null,
    el('p', { class: 'small' }, 'ใช้เครื่องร่วมกับคนอื่น เล่นเสร็จแล้วกดออกจากระบบด้วยนะ'),
    button('ออกจากระบบ', signOut, 'ghost'),
  ].filter(Boolean));
}

/** Bring this device and the account up to date. Silent: a failure changes nothing. */
export async function sync() {
  const m = playlog.me();
  if (!m) return null;
  const d = await playlog.account('me', { name: m.name, token: m.token, save: progress() });
  if (playlog.me()?.token !== m.token) return null; // signed out or changed while waiting
  if (d.ok) { adopt(d.save); changed(); return d; }
  if (d.error === 'out') { playlog.setMe(null); restoreGuest(); changed(); }
  return d;
}

/** Player 2-4 on the same device: sign in so the turn counts for their own name. */
export function openFriend(typed, done) {
  if (!win.isConnected) document.body.append(win);
  friend = done; title.textContent = '👤 รหัสของผู้เล่นร่วม';
  msg.textContent = ''; name.value = typed || ''; pin.value = '';
  body.replaceChildren(gate); win.showModal();
}

export async function openAccount() {
  if (!win.isConnected) document.body.append(win);
  friend = null; title.textContent = '👤 จำฉันไว้';
  msg.textContent = '';
  if (!playlog.me()) { body.replaceChildren(gate); win.showModal(); return; }
  profile(null); win.showModal(); msg.textContent = 'กำลังโหลดประวัติ…';
  const d = await sync();
  if (d?.ok) { profile(d); msg.textContent = ''; return; }
  if (d?.error === 'out') body.replaceChildren(gate);
  msg.textContent = d ? ERRORS[d.error] || ERRORS.net : '';
}
