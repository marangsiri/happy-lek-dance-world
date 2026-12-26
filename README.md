# DANCE PARTY (Happy & Lek Dance World)

เกมเต้นหน้ากล้อง ให้คะแนนจากท่าที่ตรวจจับได้จริง (MediaPipe Pose) ทำงานในเบราว์เซอร์ ไม่มี server

## เล่นยังไง
หน้าแรก → เลือกตัวละคร → Solo Dance → เลือกเพลง → ความยาก → ตรวจกล้อง → เริ่มเต้น → ผลคะแนน

- โค้ชเป็นเส้น AR (สลับเป็นตัวการ์ตูน 3D ได้) ซ้ายสีฟ้า ขวาสีชมพู หันหน้าเข้าหาผู้เล่นแบบส่องกระจก
- เพลง: จังหวะในตัวเกม 3 แบบ หรือวางลิงก์ YouTube แล้วเคาะจังหวะ (Tap BPM)
- ภาพกล้องประมวลผลในเครื่อง ไม่บันทึก ไม่ส่งออก

## ติดตั้ง / ทดสอบในเครื่อง
ไม่มีขั้นตอน build

```bash
python3 -m http.server 8765
```

เปิด `http://localhost:8765/` (เกม) และ `http://localhost:8765/tests.html` (ชุดทดสอบ)

## Deploy
อัปทั้งโฟลเดอร์ขึ้น GitHub แล้วเปิด Settings → Pages → Deploy from branch (main, root)
กล้องต้องใช้ HTTPS หรือ localhost เท่านั้น เปิดไฟล์ `index.html` ตรง ๆ จะใช้ไม่ได้

## ต้องใช้อินเทอร์เน็ต
Three.js และ MediaPipe โหลดจาก jsDelivr, โมเดลตรวจท่าจาก Google Storage, ฟอนต์จาก Google Fonts, วิดีโอจาก YouTube

## โครงสร้าง
| ที่อยู่ | หน้าที่ |
|---|---|
| `js/dance/` | คลังท่า, timeline, การให้คะแนน (ไม่พึ่ง DOM) |
| `js/pose/` | กล้อง และแปลง landmark เป็นมุมข้อต่อ |
| `js/avatar/` | โค้ชเส้น AR และตัวการ์ตูน 3D |
| `js/music/` | YouTube และจังหวะในตัว |
| `js/economy/` | DC, XP, Personal Best (เก็บในเครื่อง) |
| `js/screens/`, `js/main.js` | หน้าจอ |
| `tools/crop_assets.py` | ตัดภาพจาก `../Dance Party/` เป็น WebP โปร่งใส |

**Database Schema:** ยังไม่มีฐานข้อมูล ข้อมูลอยู่ใน `localStorage` คีย์ `hlDance.v1`:
`character, dc, xp, best{songKey: %}, claimed[matchId], songs[], settings{delay, skeleton, coach, reduceMotion}`

## ข้อจำกัดที่ทราบ (Known Limitations)
- เกณฑ์คะแนนยังไม่ได้ปรับกับคนเต้นจริง
- เกมฟังจังหวะเพลง YouTube เองไม่ได้ ท่าเต้นไม่ใช่ท่าจาก MV
- กล้องเดียววัดความลึกและการหมุนตัวไม่ได้
- คะแนนและ DC แก้ได้จากเครื่องผู้เล่น ไม่กันโกง
- ตัวละคร 3D สร้างจากรูปทรงพื้นฐาน ยังไม่ใช่โมเดล GLB ที่สวยเท่าภาพต้นแบบ
- เพลง YouTube บางเพลงไม่อนุญาตให้ฝัง

## Roadmap
1. ✅ Foundation
2. 🔶 Core Dance: ทำแล้ว รอทดสอบกับคนจริง
3. ⬜ Local Battle → Online Battle
4. ⬜ Shop, Dressing Room, Quest, Achievement, Leaderboard
5. ⬜ Practice, Create Your Dance, Live Camera, บันทึกวิดีโอ
6. ⬜ Final review ข้ามอุปกรณ์
