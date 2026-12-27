// DANCE PARTY: บันทึกว่าใครเข้ามาเล่นเมื่อไร (ชื่อเล่น เวลา เกม เพลง) ไม่มีภาพหรือเสียง
// รายชื่ออยู่ในชีตของเจ้าของเท่านั้น ลิงก์สาธารณะตอบกลับแค่ "จำนวน"
// บัญชีผู้เล่น: ชื่อเล่น + รหัส 4 หลัก เก็บเป็น hash + salt ในชีต "บัญชีผู้เล่น" ไม่เก็บและไม่ส่งรหัสกลับ
// ครูรีเซ็ตรหัสที่ลืมได้จากเมนู DANCE PARTY ในชีต หรือปุ่มแอดมินในเกม (คะแนนเดิมยังอยู่)
var SHEET = 'ผู้เล่น';
var TZ = 'Asia/Bangkok';
// รหัสของหน้าครู (ใส่ค่าจริงในตัวแก้ Apps Script เท่านั้น ห้ามใส่ในสำเนาที่ขึ้น GitHub) ว่าง = ปิดหน้าครู
var TEACHER_KEY = '';
// รหัสสั้นสำหรับปุ่มแอดมินในหน้าเกม (ใส่ค่าจริงในตัวแก้เท่านั้นเช่นกัน) ว่าง = ปิดปุ่มแอดมิน
// ใส่ผิดครบ MAX_WRONG ครั้ง จะล็อก 10 นาที กันคนเดารหัส
var ADMIN_CODE = '';
var MAX_WRONG = 8;
var ALIVE = 100; // วินาที: ไม่ส่งสัญญาณนานกว่านี้ = ออฟไลน์แล้ว

function sheet_() {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var s = book.getSheetByName(SHEET);
  if (!s) {
    s = book.insertSheet(SHEET);
    s.appendRow(['วันที่', 'เวลา', 'ชื่อผู้เล่น', 'เกม', 'เพลง', 'รหัสเครื่อง']);
    s.setFrozenRows(1);
    s.getRange('A:F').setNumberFormat('@'); // เก็บเป็นข้อความ กันสูตรและการแปลงวันที่
  }
  return s;
}

// ตัดให้สั้น และไม่ให้ขึ้นต้นเป็นสูตร
function clean_(v) { return String(v || '').slice(0, 60).replace(/^[=+\-@]+/, ''); }

// คนที่เปิดเกมอยู่ตอนนี้ เก็บชั่วคราวใน Cache ไม่ลงชีต
function online_() {
  var all = JSON.parse(CacheService.getScriptCache().get('online') || '{}'), now = Date.now(), live = {};
  Object.keys(all).forEach(function (k) { if (now - all[k].at < ALIVE * 1000) live[k] = all[k]; });
  return live;
}

function ping_(d) {
  var live = online_(), id = clean_(d.device);
  if (!id) return;
  if (d.gone) delete live[id];
  else if (live[id] || Object.keys(live).length < 200) {
    live[id] = { name: clean_(d.name) || 'ยังไม่ลงชื่อ', doing: clean_(d.doing), since: live[id] ? live[id].since : Date.now(), at: Date.now() };
  }
  CacheService.getScriptCache().put('online', JSON.stringify(live), ALIVE * 2);
}

// รายชื่อที่ผู้เล่นด้วยกันเห็น: ชื่อเล่นกับ "กำลังเล่นอยู่ไหม" เท่านั้น
function who_() {
  var live = online_();
  return Object.keys(live).map(function (k) { return [live[k].name, /^กำลังเล่น/.test(live[k].doing)]; });
}

// ---- คะแนนและอันดับ ----
function scoreSheet_() {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var s = book.getSheetByName('คะแนน');
  if (!s) {
    s = book.insertSheet('คะแนน');
    s.appendRow(['วันที่', 'เวลา', 'ชื่อผู้เล่น', 'เกม', 'เพลง', 'คะแนน', 'เปอร์เซ็นต์', 'ดาว']);
    s.setFrozenRows(1);
    s.getRange('A:E').setNumberFormat('@');
  }
  return s;
}
function scoreRows_() { return scoreSheet_().getDataRange().getDisplayValues().slice(1); }

function num_(v, max) { v = Math.round(Number(v)); return v > 0 ? Math.min(v, max) : 0; }

function score_(d) {
  var name = clean_(d.name).trim();
  if (!name) return;
  name = owned_(name, d.token);
  // ส่งซ้ำรอบเดิมไม่นับ
  var cache = CacheService.getScriptCache(), key = 'r:' + clean_(d.round) + name;
  if (cache.get(key)) return;
  cache.put(key, '1', 21600);
  var now = new Date(), s = scoreSheet_();
  var row = [Utilities.formatDate(now, TZ, 'yyyy-MM-dd'), Utilities.formatDate(now, TZ, 'HH:mm:ss'), name,
    clean_(d.game), clean_(d.song), num_(d.points, 200000), num_(d.percent, 100), num_(d.stars, 5)];
  var range = s.getRange(s.getLastRow() + 1, 1, 1, row.length);
  range.setNumberFormats([['@', '@', '@', '@', '@', '0', '0', '0']]);
  range.setValues([row]);
}

// อันดับ: รวมคะแนนของชื่อเดียวกัน คืน [ชื่อ, คะแนนสะสม, เปอร์เซ็นต์ดีที่สุด, จำนวนรอบ]
function ranking_(rows) {
  var by = {};
  rows.forEach(function (r) {
    var k = 'n:' + nameKey_(r[2]), p = by[k] || (by[k] = [r[2], 0, 0, 0]);
    p[1] += Number(String(r[5]).replace(/,/g, '')) || 0;
    p[2] = Math.max(p[2], Number(r[6]) || 0);
    p[3]++;
  });
  return Object.keys(by).map(function (k) { return by[k]; })
    .sort(function (a, b) { return b[1] - a[1] || b[2] - a[2]; });
}
function board_(rows) { return ranking_(rows).slice(0, 20); }

// ---- บัญชีผู้เล่น ----
var LOCK_EVERY = 5; // ใส่รหัสผิดครบทุก 5 ครั้ง ล็อกชื่อนั้น 10 นาที (ครบ 15 ครั้งขึ้นไป ล็อก 24 ชั่วโมง)

// ชื่อเดียวกันแม้พิมพ์ตัวใหญ่เล็กหรือเว้นวรรคต่างกัน
function nameKey_(v) { return String(v || '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase(); }

function accountSheet_() {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var s = book.getSheetByName('บัญชีผู้เล่น');
  if (!s) {
    s = book.insertSheet('บัญชีผู้เล่น');
    s.appendRow(['ชื่อผู้เล่น', 'salt', 'hash', 'สร้างเมื่อ', 'เข้าล่าสุด', 'ผิดติดกัน', 'ล็อกถึง', 'ข้อมูลเกม']);
    s.setFrozenRows(1);
    s.getRange('A:H').setNumberFormat('@');
  }
  return s;
}
function find_(name) {
  var key = nameKey_(name), rows = accountSheet_().getDataRange().getDisplayValues();
  for (var i = 1; i < rows.length; i++) {
    if (nameKey_(rows[i][0]) === key) return { row: i + 1, name: rows[i][0], salt: rows[i][1], hash: rows[i][2], wrong: Number(rows[i][5]) || 0, until: Number(rows[i][6]) || 0, save: rows[i][7] };
  }
  return null;
}
function put_(row, col, values) { accountSheet_().getRange(row, col, 1, values.length).setNumberFormat('@').setValues([values.map(String)]); }

// กุญแจลับของสคริปต์ สร้างเองครั้งแรก ไม่อยู่ในชีต จึงเดารหัสจากชีตอย่างเดียวไม่ได้
function secret_() {
  var p = PropertiesService.getScriptProperties(), v = p.getProperty('SECRET');
  if (!v) { v = Utilities.getUuid() + Utilities.getUuid(); p.setProperty('SECRET', v); }
  return v;
}
function hmac_(text) { return Utilities.base64Encode(Utilities.computeHmacSha256Signature(text, secret_(), Utilities.Charset.UTF_8)); }
function hashPin_(salt, pin) { return hmac_('pin|' + salt + '|' + pin); }
// ตั๋วที่เครื่องผู้เล่นเก็บไว้แทนรหัส เปลี่ยนรหัสหรือรีเซ็ตแล้วตั๋วเก่าใช้ไม่ได้
function token_(a) { return hmac_('token|' + nameKey_(a.name) + '|' + a.hash); }
function valid_(a, token) { return !!(a && a.hash && token && String(token) === token_(a)); }
// ชื่อที่มีรหัสแล้ว แต่คนส่งไม่มีตั๋ว = บันทึกเป็นแขก ไม่ปนกับเจ้าของชื่อ
function owned_(name, token) {
  var a = find_(name);
  if (!a || !a.hash) return name;
  return valid_(a, token) ? a.name : name + ' (แขก)';
}

// เก็บเฉพาะค่าที่เกมรู้จัก และรวมแบบเอาค่ามากกว่า เล่นสองเครื่องสลับกันจึงไม่หาย
function merge_(old, fresh) {
  old = old || {}; fresh = fresh || {};
  var out = { dc: Math.max(num_(old.dc, 1e7), num_(fresh.dc, 1e7)), xp: Math.max(num_(old.xp, 1e7), num_(fresh.xp, 1e7)), character: '', best: {} };
  out.character = /^[a-z]{1,12}$/.test(fresh.character) ? fresh.character : /^[a-z]{1,12}$/.test(old.character) ? old.character : 'star';
  [old.best || {}, fresh.best || {}].forEach(function (b) {
    Object.keys(b).forEach(function (k) {
      var key = String(k).slice(0, 80), v = num_(b[k], 100);
      if (v && (out.best.hasOwnProperty(key) || Object.keys(out.best).length < 200)) out.best[key] = Math.max(out.best.hasOwnProperty(key) ? out.best[key] : 0, v);
    });
  });
  return out;
}
function stored_(a) { try { return JSON.parse(a.save || '{}'); } catch (e) { return {}; } }

// ประวัติของเจ้าของบัญชีเอง
function stats_(name) {
  var key = nameKey_(name), all = scoreRows_(), rank = 0, mine = [0, 0, 0];
  ranking_(all).some(function (p, i) { if (nameKey_(p[0]) !== key) return false; rank = i + 1; mine = [p[1], p[2], p[3]]; return true; });
  var recent = all.filter(function (r) { return nameKey_(r[2]) === key; }).slice(-10).reverse()
    .map(function (r) { return [r[0], r[3], r[4], Number(String(r[5]).replace(/,/g, '')) || 0, Number(r[6]) || 0]; });
  var plays = rows_().filter(function (r) { return nameKey_(r[2]) === key; }).length;
  return { rank: rank, points: mine[0], best: mine[1], rounds: mine[2], plays: plays, recent: recent };
}

function welcome_(a, save) {
  put_(a.row, 8, [JSON.stringify(save)]);
  put_(a.row, 5, [today_()]);
  return { ok: true, name: a.name, token: token_(a), save: save, stats: stats_(a.name) };
}

// เรียกอยู่ภายใต้ Lock ของ doPost: สองเครื่องจองชื่อเดียวกันพร้อมกันไม่ได้ และนับครั้งที่ผิดได้ครบ
function account_(d) {
  var name = clean_(d.name).replace(/\s+/g, ' ').trim().slice(0, 14);
  if (!name || name === 'ไม่ระบุชื่อ' || name === 'ยังไม่ลงชื่อ' || /\(แขก\)$/.test(name)) return { ok: false, error: 'name' };
  var a = find_(name);
  if (d.kind === 'me') {
    if (!valid_(a, d.token)) return { ok: false, error: 'out' };
    return welcome_(a, merge_(stored_(a), d.save));
  }
  var pin = String(d.pin || '');
  if (!/^\d{4}$/.test(pin)) return { ok: false, error: 'pin' };
  if (d.kind === 'register') {
    if (a && a.hash) return { ok: false, error: 'taken' };
    var salt = Utilities.getUuid(), hash = hashPin_(salt, pin);
    var row = a ? a.row : accountSheet_().getLastRow() + 1;
    put_(row, 1, [a ? a.name : name, salt, hash, today_(), today_(), 0, 0]);
    return welcome_({ row: row, name: a ? a.name : name, hash: hash }, merge_(a ? stored_(a) : {}, d.save));
  }
  if (!a) return { ok: false, error: 'none' };
  if (!a.hash) return { ok: false, error: 'reset' };
  if (Date.now() < a.until) return { ok: false, error: 'locked' };
  if (hashPin_(a.salt, pin) !== a.hash) {
    var wrong = a.wrong + 1, wait = wrong % LOCK_EVERY ? 0 : wrong >= 15 ? 86400000 : 600000;
    put_(a.row, 6, [wrong, wait ? Date.now() + wait : 0]);
    return { ok: false, error: wait ? 'locked' : 'wrong' };
  }
  put_(a.row, 6, [0, 0]);
  return welcome_(a, merge_({}, stored_(a))); // เหรียญของคนที่ใช้เครื่องก่อนหน้าไม่ปนเข้าบัญชี
}

// เมนูในชีต สำหรับครูรีเซ็ตรหัสที่เด็กลืม
function onOpen() { SpreadsheetApp.getUi().createMenu('DANCE PARTY').addItem('รีเซ็ตรหัสผู้เล่น', 'resetPinMenu').addToUi(); }
function resetPinMenu() {
  var ui = SpreadsheetApp.getUi(), r = ui.prompt('รีเซ็ตรหัสผู้เล่น', 'พิมพ์ชื่อเล่นของคนที่ลืมรหัส', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var a = find_(r.getResponseText());
  if (!a) { ui.alert('ไม่พบชื่อนี้'); return; }
  reset_(a.name);
  ui.alert('รีเซ็ตแล้ว ให้ ' + a.name + ' เข้าเกมด้วยชื่อเดิมแล้วตั้งรหัสใหม่ คะแนนยังอยู่');
}

// ครูรีเซ็ตรหัส: ลบ hash ผู้เล่นตั้งรหัสใหม่ด้วยชื่อเดิมได้ คะแนนและข้อมูลเกมยังอยู่
function reset_(name) {
  var a = find_(name);
  if (!a) return;
  put_(a.row, 2, ['', '']);
  put_(a.row, 6, [0, 0]);
}
function accounts_() {
  return accountSheet_().getDataRange().getDisplayValues().slice(1).filter(function (r) { return r[0]; })
    .map(function (r) { return [r[0], r[2] ? 'มีรหัส' : 'รอตั้งรหัสใหม่', r[4]]; });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var d = JSON.parse(e.postData.contents);
    if (d.kind === 'ping') { ping_(d); return json_({ ok: true, who: who_() }); }
    if (d.kind === 'score') { score_(d); return json_({ ok: true }); }
    if (d.kind === 'admin') return json_(admin_(d));
    if (d.kind === 'register' || d.kind === 'login' || d.kind === 'me') return json_(account_(d));
    var now = new Date();
    var s = sheet_();
    var row = [Utilities.formatDate(now, TZ, 'yyyy-MM-dd'), Utilities.formatDate(now, TZ, 'HH:mm:ss'),
      clean_(d.name).trim() ? owned_(clean_(d.name).trim(), d.token) : 'ไม่ระบุชื่อ', clean_(d.game), clean_(d.song), clean_(d.device)];
    s.getRange(s.getLastRow() + 1, 1, 1, row.length).setNumberFormat('@').setValues([row]);
    return json_({ ok: true });
  } finally { lock.releaseLock(); }
}

function rows_() { return sheet_().getDataRange().getDisplayValues().slice(1); }
function today_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
function onDay_(rows, day) { return rows.filter(function (r) { return r[0] === day; }); }

function doGet(e) {
  if (e && e.parameter && e.parameter.page === 'teacher') return teacherPage_(String(e.parameter.key || ''));
  if (e && e.parameter && e.parameter.page === 'board') {
    var all = scoreRows_();
    return json_({ ok: true, today: board_(onDay_(all, today_())), all: board_(all) });
  }
  var rows = rows_();
  // ลิงก์สาธารณะ: จำนวน และชื่อเล่นของคนที่ออนไลน์ตอนนี้ (ไม่มีประวัติย้อนหลัง)
  var who = who_();
  return json_({ ok: true, today: count_(onDay_(rows, today_())), all: count_(rows), online: who.length, who: who, ranks: true, accounts: true, admin: !!ADMIN_CODE });
}

// ข้อมูลของหน้าครู เรียกจากหน้าเว็บผ่าน google.script.run และต้องมีรหัส
function teacherData(key, day) {
  if (!TEACHER_KEY || key !== TEACHER_KEY) return { ok: false };
  return report_(day);
}

// ปุ่มแอดมินในหน้าเกม: เรียกอยู่ภายใต้ Lock ของ doPost จึงนับครั้งที่ผิดได้ไม่หลุด
function admin_(d) {
  if (!ADMIN_CODE) return { ok: false, error: 'off' };
  var cache = CacheService.getScriptCache(), wrong = Number(cache.get('wrong') || 0);
  if (wrong >= MAX_WRONG) return { ok: false, error: 'locked' };
  if (String(d.code) !== ADMIN_CODE) {
    cache.put('wrong', String(wrong + 1), 600);
    return { ok: false, error: wrong + 1 >= MAX_WRONG ? 'locked' : 'code' };
  }
  if (d.reset) reset_(String(d.reset));
  var report = report_(String(d.day || ''));
  report.accounts = accounts_();
  return report;
}

// ชื่อลงท้าย _ = หน้าเว็บเรียกตรงไม่ได้
function report_(day) {
  day = /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : today_();
  var rows = rows_(), byDay = {}, live = online_(), list = onDay_(rows, day);
  rows.forEach(function (r) { (byDay[r[0]] = byDay[r[0]] || []).push(r); });
  var scores = scoreRows_();
  return {
    ok: true, day: day, best: board_(onDay_(scores, day)), champs: board_(scores), total: count_(rows), count: count_(list),
    days: Object.keys(byDay).sort().reverse().slice(0, 90).map(function (d) { var c = count_(byDay[d]); return [d, c.people, c.plays]; }),
    rows: list.slice(-500).reverse().map(function (r) { return [r[1], r[2], r[3], r[4]]; }),
    online: Object.keys(live).map(function (k) { var p = live[k]; return [p.name, p.doing, Math.round((Date.now() - p.since) / 60000)]; })
  };
}

function teacherPage_(key) {
  if (!TEACHER_KEY || key !== TEACHER_KEY) return HtmlService.createHtmlOutput('<p>ลิงก์ไม่ถูกต้อง</p>');
  var html = '<!doctype html><meta charset="utf-8"><style>'
    + 'body{font-family:system-ui,sans-serif;margin:0;padding:14px;background:#f6f4ef;color:#222;max-width:760px;margin:auto}'
    + 'h1{font-size:1.3rem}h2{font-size:1.05rem;margin:22px 0 8px}.cards{display:flex;gap:10px;flex-wrap:wrap}'
    + '.card{background:#fff;border:1px solid #ddd;border-radius:12px;padding:10px 16px;min-width:120px}.card b{display:block;font-size:1.8rem}'
    + 'table{width:100%;border-collapse:collapse;background:#fff}td,th{border:1px solid #ddd;padding:6px 8px;text-align:left;font-size:.92rem}'
    + 'input,button{font-size:1rem;padding:6px 10px}tr.pick{cursor:pointer}tr.pick:hover{background:#eef6ff}</style>'
    + '<h1>DANCE PARTY · หน้าของครู</h1>'
    + '<div class="cards"><div class="card">🟢 ออนไลน์ตอนนี้<b id="on">…</b></div><div class="card">คนในวันที่เลือก<b id="ppl">…</b></div>'
    + '<div class="card">จำนวนรอบ<b id="plays">…</b></div><div class="card">คนทั้งหมด<b id="all">…</b></div></div>'
    + '<h2>🟢 ใครกำลังออนไลน์</h2><table id="live"></table>'
    + '<h2>🏆 ผู้เล่นยอดเยี่ยมตลอดกาล</h2><table id="champs"></table>'
    + '<h2>📅 เลือกวันที่ <input type="date" id="day"> <button id="now">วันนี้</button></h2><h2>🏅 ผู้เล่นยอดเยี่ยมของวันที่เลือก</h2><table id="best"></table><h2>ใครมาเล่นบ้าง</h2><table id="list"></table>'
    + '<h2>ย้อนหลังแต่ละวัน (แตะเพื่อดูรายชื่อ)</h2><table id="days"></table><p id="msg"></p>'
    + '<script>var KEY=' + JSON.stringify(key).replace(/</g, '') + ',day="";'
    + 'function $(i){return document.getElementById(i)}'
    + 'function table(id,head,rows,click){var t=$(id);t.textContent="";[head].concat(rows.length?rows:[["ยังไม่มี"]]).forEach(function(r,i){'
    + 'var tr=t.insertRow();r.forEach(function(v){var c=document.createElement(i?"td":"th");c.textContent=v;tr.appendChild(c)});'
    + 'if(i&&click&&rows.length){tr.className="pick";tr.onclick=function(){click(r)}}})}'
    + 'function load(){google.script.run.withSuccessHandler(show).withFailureHandler(function(){$("msg").textContent="โหลดไม่สำเร็จ จะลองใหม่"}).teacherData(KEY,day)}'
    + 'function show(d){if(!d.ok)return;$("msg").textContent="อัปเดตเองทุก 30 วินาที";$("on").textContent=d.online.length;$("ppl").textContent=d.count.people;'
    + '$("plays").textContent=d.count.plays;$("all").textContent=d.total.people;if(document.activeElement!==$("day"))$("day").value=d.day;'
    + 'table("live",["ชื่อ","กำลังทำอะไร","เข้ามา (นาที)"],d.online);table("list",["เวลา","ชื่อ","เกม","เพลง"],d.rows);'
    + 'var H=["อันดับ","ชื่อ","คะแนนสะสม","ดีที่สุด (%)","รอบ"];function rank(a){return a.map(function(p,i){return [["🥇","🥈","🥉"][i]||i+1].concat(p)})}'
    + 'table("champs",H,rank(d.champs));table("best",H,rank(d.best));'
    + 'table("days",["วันที่","จำนวนคน","จำนวนรอบ"],d.days,function(r){day=r[0];load();scrollTo(0,0)})}'
    + '$("day").onchange=function(){day=this.value;load()};$("now").onclick=function(){day="";load()};load();setInterval(load,30000);</scr' + 'ipt>';
  return HtmlService.createHtmlOutput(html).setTitle('DANCE PARTY หน้าครู').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// คน = นับตามชื่อผู้เล่น (เปลี่ยนเครื่องก็ยังเป็นคนเดิม) คนที่ไม่ลงชื่อนับตามเครื่อง
function count_(rows) {
  var people = {};
  rows.forEach(function (r) { people[r[2] === 'ไม่ระบุชื่อ' ? 'd:' + r[5] : 'n:' + nameKey_(r[2])] = 1; });
  return { people: Object.keys(people).length, plays: rows.length };
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
