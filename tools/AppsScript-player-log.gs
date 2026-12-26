// DANCE PARTY: บันทึกว่าใครเข้ามาเล่นเมื่อไร (ชื่อเล่น เวลา เกม เพลง) ไม่มีภาพหรือเสียง
// รายชื่ออยู่ในชีตของเจ้าของเท่านั้น ลิงก์สาธารณะตอบกลับแค่ "จำนวน"
var SHEET = 'ผู้เล่น';
var TZ = 'Asia/Bangkok';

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

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var d = JSON.parse(e.postData.contents);
    var now = new Date();
    var s = sheet_();
    var row = [Utilities.formatDate(now, TZ, 'yyyy-MM-dd'), Utilities.formatDate(now, TZ, 'HH:mm:ss'),
      clean_(d.name) || 'ไม่ระบุชื่อ', clean_(d.game), clean_(d.song), clean_(d.device)];
    s.getRange(s.getLastRow() + 1, 1, 1, row.length).setNumberFormat('@').setValues([row]);
    return json_({ ok: true });
  } finally { lock.releaseLock(); }
}

function doGet() {
  var rows = sheet_().getDataRange().getDisplayValues().slice(1);
  var today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  return json_({ ok: true, today: count_(rows.filter(function (r) { return r[0] === today; })), all: count_(rows) });
}

// คน = นับจากเครื่อง + ชื่อ ไม่ซ้ำ
function count_(rows) {
  var people = {};
  rows.forEach(function (r) { people[r[5] + '|' + r[2]] = 1; });
  return { people: Object.keys(people).length, plays: rows.length };
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
