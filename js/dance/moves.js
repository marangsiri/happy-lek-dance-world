// Move library. Every pose is written in the PLAYER's anatomical left/right.
// Limb angle = degrees in the frontal plane: 0 = hanging down, 90 = out to that side,
// 180 = straight up, negative = across the body. Only the coach renderer mirrors (mirrorPose).

export const RULES_VERSION = 3;

export const NEUTRAL = Object.freeze({
  uaL: 10, faL: 10, uaR: 10, faR: 10,   // upper arm / forearm
  thL: 4, shL: 3, thR: 4, shR: 3,       // thigh / shin
  crouch: 0, jump: 0, hands: 1.6,       // crouch, hip rise (torso lengths), wrist gap (shoulder widths)
  hipX: 0, headX: 0,                    // hips / head pushed to the player's left (+) or right (-), in torso lengths
  moveX: 0,                             // whole body walked from where it started: left (+) or right (-)
});

const P = (o = {}) => ({ ...NEUTRAL, ...o });
const ARM = ['uaL', 'faL', 'uaR', 'faR'];
const LEG = ['thL', 'shL', 'thR', 'shR'];

const clapOpen = P({ uaL: 70, faL: 80, uaR: 70, faR: 80, hands: 3.4 });
const clapShut = P({ uaL: 25, faL: -75, uaR: 25, faR: -75, hands: 0.2, fwd: 55 });

// The same move to the player's left and right: d is +1 for left, -1 for right.
function sides(make) {
  return [['L', 1, 'ซ้าย'], ['R', -1, 'ขวา']].flatMap(([s, d, th]) => make(s, d, th).map((m) => ({ ...m, side: s })));
}

// level: 1 easy, 2 normal, 3 hard. keys: poses hit on successive beats.
export const MOVES = [
  { id: 'leftUp', level: 1, th: 'ยกมือซ้าย', en: 'Raise Left Hand', icon: '🙋', side: 'L', use: ARM,
    keys: [P({ uaL: 165, faL: 175 })] },
  { id: 'rightUp', level: 1, th: 'ยกมือขวา', en: 'Raise Right Hand', icon: '🙋', side: 'R', use: ARM,
    keys: [P({ uaR: 165, faR: 175 })] },
  { id: 'bothUp', level: 1, th: 'ชูสองมือ', en: 'Raise Both Hands', icon: '🙌', side: 'LR', use: ARM,
    keys: [P({ uaL: 160, faL: 172, uaR: 160, faR: 172 })] },
  { id: 'wings', level: 1, th: 'กางแขน', en: 'Arms Out', icon: '✈️', side: 'LR', use: ARM,
    keys: [P({ uaL: 90, faL: 90, uaR: 90, faR: 90, hands: 4 })] },
  { id: 'strongL', level: 2, th: 'ซ้ายชี้ฟ้า ขวากาง', en: 'Disco Left', icon: '🕺', side: 'LR', use: ARM,
    keys: [P({ uaL: 140, faL: 140, uaR: 55, faR: -20 })] },
  { id: 'strongR', level: 2, th: 'ขวาชี้ฟ้า ซ้ายกาง', en: 'Disco Right', icon: '🕺', side: 'LR', use: ARM,
    keys: [P({ uaR: 140, faR: 140, uaL: 55, faL: -20 })] },
  { id: 'muscle', level: 2, th: 'เบ่งกล้าม', en: 'Power Up', icon: '💪', side: 'LR', use: ARM,
    keys: [P({ uaL: 90, faL: 180, uaR: 90, faR: 180 })] },
  { id: 'clap', level: 1, th: 'ปรบมือ', en: 'Clap', icon: '👏', side: 'LR', use: [...ARM, 'hands'],
    keys: [clapOpen, clapShut, clapOpen, clapShut] },
  { id: 'stepL', level: 1, th: 'ก้าวซ้าย', en: 'Step Left', icon: '⬅️', side: 'L', legs: true, use: ['thL', 'shL', 'uaL', 'uaR'], main: ['thL', 'shL'],
    keys: [P({ thL: 32, shL: 30, uaL: 50, faL: 60, uaR: 30, faR: 30 })] },
  { id: 'stepR', level: 1, th: 'ก้าวขวา', en: 'Step Right', icon: '➡️', side: 'R', legs: true, use: ['thR', 'shR', 'uaL', 'uaR'], main: ['thR', 'shR'],
    keys: [P({ thR: 32, shR: 30, uaR: 50, faR: 60, uaL: 30, faL: 30 })] },
  { id: 'squat', level: 1, th: 'ย่อตัว', en: 'Squat', icon: '⬇️', side: 'LR', legs: true, use: ['crouch', 'thL', 'thR'], main: ['crouch'],
    keys: [P({ crouch: 0.3, thL: 32, shL: -6, thR: 32, shR: -6, uaL: 55, faL: -30, uaR: 55, faR: -30 })] },
  { id: 'headL', level: 1, th: 'เอียงหัวซ้าย', en: 'Head Left', icon: '↩️', side: 'L', use: ['headX'],
    keys: [P({ headX: 0.26, uaL: 40, faL: -50, uaR: 40, faR: -50 })] },
  { id: 'headR', level: 1, th: 'เอียงหัวขวา', en: 'Head Right', icon: '↪️', side: 'R', use: ['headX'],
    keys: [P({ headX: -0.26, uaL: 40, faL: -50, uaR: 40, faR: -50 })] },
  { id: 'hipL', level: 1, th: 'โยกเอวซ้าย', en: 'Hips Left', icon: '💃', side: 'L', legs: true, use: ['hipX'],
    keys: [P({ hipX: 0.3, uaL: 45, faL: -50, uaR: 45, faR: -50 })] },
  { id: 'hipR', level: 1, th: 'โยกเอวขวา', en: 'Hips Right', icon: '💃', side: 'R', legs: true, use: ['hipX'],
    keys: [P({ hipX: -0.3, uaL: 45, faL: -50, uaR: 45, faR: -50 })] },
  { id: 'jump', level: 1, th: 'กระโดด', en: 'Jump', icon: '⬆️', side: 'LR', legs: true, use: ['jump'],
    keys: [P({ jump: 0.22, uaL: 140, faL: 150, uaR: 140, faR: 150 })] },
  { id: 'kickL', level: 3, th: 'แตะขาซ้ายออกข้าง', en: 'Side Kick Left', icon: '🦵', side: 'L', legs: true, use: ['thL', 'shL', 'uaL', 'uaR'], main: ['thL', 'shL'],
    keys: [P({ thL: 48, shL: 48, uaL: 90, faL: 90, uaR: 90, faR: 90 })] },
  { id: 'kickR', level: 3, th: 'แตะขาขวาออกข้าง', en: 'Side Kick Right', icon: '🦵', side: 'R', legs: true, use: ['thR', 'shR', 'uaL', 'uaR'], main: ['thR', 'shR'],
    keys: [P({ thR: 48, shR: 48, uaL: 90, faL: 90, uaR: 90, faR: 90 })] },
  { id: 'armWave', level: 3, th: 'โบกคลื่นแขน', en: 'Arm Wave', icon: '🌊', side: 'LR', use: ARM,
    keys: [P({ uaL: 90, faL: 165, uaR: 90, faR: 20 }), P({ uaL: 90, faL: 20, uaR: 90, faR: 165 }),
           P({ uaL: 90, faL: 165, uaR: 90, faR: 20 }), P({ uaL: 90, faL: 20, uaR: 90, faR: 165 })] },
  // walking
  { id: 'walkL', level: 1, th: 'เดินไปทางซ้าย', en: 'Walk Left', icon: '🚶', side: 'L', legs: true, use: ['moveX'],
    keys: [P({ moveX: 0.6, thL: 24, shL: 18, uaL: 70, faL: 110, uaR: 30, faR: -30 })] },
  { id: 'walkR', level: 1, th: 'เดินไปทางขวา', en: 'Walk Right', icon: '🚶', side: 'R', legs: true, use: ['moveX'],
    keys: [P({ moveX: -0.6, thR: 24, shR: 18, uaR: 70, faR: 110, uaL: 30, faL: -30 })] },
  { id: 'walkWaveL', level: 2, th: 'เดินซ้าย โบกมือ', en: 'Walk & Wave Left', icon: '👋', side: 'L', legs: true, use: ['moveX', 'uaL', 'faL'], main: ['moveX'],
    keys: [P({ moveX: 0.6, uaL: 135, faL: 165 })] },
  { id: 'walkWaveR', level: 2, th: 'เดินขวา โบกมือ', en: 'Walk & Wave Right', icon: '👋', side: 'R', legs: true, use: ['moveX', 'uaR', 'faR'], main: ['moveX'],
    keys: [P({ moveX: -0.6, uaR: 135, faR: 165 })] },
  // jumping
  { id: 'jack', level: 2, th: 'กระโดดตบ', en: 'Jumping Jack', icon: '🤸', side: 'LR', legs: true, use: ['jump', 'uaL', 'uaR'], main: ['jump'],
    keys: [P({ jump: 0.22, thL: 22, shL: 22, thR: 22, shR: 22, uaL: 165, faL: 178, uaR: 165, faR: 178 })] },
  { id: 'starJump', level: 3, th: 'กระโดดรูปดาว', en: 'Star Jump', icon: '🌟', side: 'LR', legs: true, use: ['jump', 'uaL', 'uaR', 'faL', 'faR'], main: ['jump'],
    keys: [P({ jump: 0.25, thL: 32, shL: 32, thR: 32, shR: 32, uaL: 125, faL: 125, uaR: 125, faR: 125 })] },
  // waving and hands; `quick` moves change pose on every beat
  { id: 'waveL', level: 1, th: 'โบกมือซ้าย', en: 'Wave Left', icon: '👋', side: 'L', use: ARM, quick: true,
    keys: [140, 205, 140, 205].map((fa) => P({ uaL: 130, faL: fa })) },
  { id: 'waveR', level: 1, th: 'โบกมือขวา', en: 'Wave Right', icon: '👋', side: 'R', use: ARM, quick: true,
    keys: [140, 205, 140, 205].map((fa) => P({ uaR: 130, faR: fa })) },
  { id: 'waveBoth', level: 1, th: 'โบกสองมือซ้ายขวา', en: 'Sky Wave', icon: '🙌', side: 'LR', use: ARM, quick: true,
    keys: [1, -1, 1, -1].map((d) => P({ uaL: 180 - 32 * d, faL: 180 - 32 * d, uaR: 180 + 32 * d, faR: 180 + 32 * d })) },
  { id: 'switch', level: 1, th: 'สลับแขนขึ้น', en: 'Up and Down', icon: '🔀', side: 'LR', use: ARM, quick: true,
    keys: [1, 0, 1, 0].map((l) => P(l ? { uaL: 165, faL: 175, uaR: 30, faR: 30 } : { uaR: 165, faR: 175, uaL: 30, faL: 30 })) },
  { id: 'vee', level: 1, th: 'ชูแขนรูปตัววี', en: 'Big V', icon: '✌️', side: 'LR', use: ARM,
    keys: [P({ uaL: 135, faL: 135, uaR: 135, faR: 135 })] },
  { id: 'lowVee', level: 1, th: 'กางแขนเฉียงลง', en: 'Low V', icon: '🔻', side: 'LR', use: ARM,
    keys: [P({ uaL: 48, faL: 48, uaR: 48, faR: 48 })] },
  { id: 'pointL', level: 1, th: 'ชี้ฟ้าซ้าย เท้าเอว', en: 'Point Left', icon: '☝️', side: 'L', use: ARM,
    keys: [P({ uaL: 125, faL: 125, uaR: 45, faR: -60 })] },
  { id: 'pointR', level: 1, th: 'ชี้ฟ้าขวา เท้าเอว', en: 'Point Right', icon: '☝️', side: 'R', use: ARM,
    keys: [P({ uaR: 125, faR: 125, uaL: 45, faL: -60 })] },
  { id: 'egypt', level: 2, th: 'ท่าอียิปต์สลับ', en: 'Egyptian', icon: '🔄', side: 'LR', use: ARM, quick: true,
    keys: [1, 0, 1, 0].map((l) => P({ uaL: 90, faL: l ? 180 : 0, uaR: 90, faR: l ? 0 : 180 })) },
  { id: 'punch', level: 2, th: 'ชกออกข้างสลับ', en: 'Side Punch', icon: '🥊', side: 'LR', use: ARM, quick: true,
    keys: [1, 0, 1, 0].map((l) => P(l ? { uaL: 90, faL: 90, uaR: 35, faR: 160 } : { uaR: 90, faR: 90, uaL: 35, faL: 160 })) },
  { id: 'march', level: 2, th: 'ยกเข่าสลับ', en: 'Knees Up', icon: '🏃', side: 'LR', legs: true, use: ['thL', 'thR', 'shL', 'shR'], quick: true,
    keys: [1, 0, 1, 0].map((l) => P(l ? { thL: 48, shL: -5, uaL: 40, faL: 40, uaR: 100, faR: 170 } : { thR: 48, shR: -5, uaR: 40, faR: 40, uaL: 100, faL: 170 })) },
  { id: 'hip', level: 3, th: 'ดิสโก้ส่ายตัว', en: 'Disco Sway', icon: '💃', side: 'LR', use: ARM,
    keys: [P({ uaL: 140, faL: 160, uaR: 35, faR: -60, sway: 1 }), P({ uaR: 140, faR: 160, uaL: 35, faL: -60, sway: -1 })] },

  // travelling across the floor
  ...sides((s, d, th) => [
    { id: `walk3${s}`, level: 1, th: `เดินสามก้าวไป${th}`, en: 'Three Steps', icon: '👣', legs: true, use: ['moveX'],
      keys: [0.3, 0.5, 0.7].map((x, i) => P({ moveX: d * x, uaL: i % 2 ? 110 : 60, faL: i % 2 ? 150 : 100, uaR: i % 2 ? 60 : 110, faR: i % 2 ? 100 : 150 })) },
    { id: `slide${s}`, level: 1, th: `สไลด์ไป${th}`, en: 'Big Slide', icon: '🛝', legs: true, use: ['moveX', 'uaL', 'uaR'], main: ['moveX'],
      keys: [P({ moveX: d * 0.65, uaL: 90, faL: 90, uaR: 90, faR: 90 })] },
    { id: `walkClap${s}`, level: 1, th: `เดิน${th} ตบมือเหนือหัว`, en: 'Walk & Clap', icon: '👏', legs: true, use: ['moveX', 'uaL', 'uaR', 'hands'], main: ['moveX'],
      keys: [P({ moveX: d * 0.6, uaL: 155, faL: 200, uaR: 155, faR: 200, hands: 0.3 })] },
    { id: `hop${s}`, level: 1, th: `กระโดดย้ายไป${th}`, en: 'Side Hop', icon: '🐰', legs: true, use: ['jump', 'moveX'],
      keys: [P({ moveX: d * 0.6, jump: 0.2, uaL: 60, faL: 120, uaR: 60, faR: 120 })] },
    { id: `lunge${s}`, level: 2, th: `ย่อก้าวไป${th}`, en: 'Low Step', icon: '🏂', legs: true, use: ['moveX', 'crouch'], main: ['crouch'],
      keys: [P({ moveX: d * 0.55, crouch: 0.22, thL: 30, shL: -4, thR: 30, shR: -4, uaL: 80, faL: 40, uaR: 80, faR: 40 })] },
  ]),
  { id: 'crossFloor', level: 1, th: 'ข้ามฟลอร์ซ้าย–ขวา', en: 'Cross the Floor', icon: '↔️', side: 'LR', legs: true, use: ['moveX'],
    keys: [0.4, 0.7, -0.4, -0.7].map((x) => P({ moveX: x, uaL: 120, faL: 160, uaR: 120, faR: 160 })) },
  // more jumps
  { id: 'jumpTwice', level: 1, th: 'กระโดดสองที', en: 'Double Jump', icon: '🦘', side: 'LR', legs: true, use: ['jump'],
    keys: [P({ jump: 0.2, uaL: 50, faL: 50, uaR: 50, faR: 50 }), P({ jump: 0.22, uaL: 150, faL: 165, uaR: 150, faR: 165 })] },
  { id: 'jumpClap', level: 1, th: 'กระโดดตบมือ', en: 'Jump & Clap', icon: '🎉', side: 'LR', legs: true, use: ['jump', 'uaL', 'uaR', 'hands'], main: ['jump'],
    keys: [P({ jump: 0.22, uaL: 155, faL: 200, uaR: 155, faR: 200, hands: 0.3 })] },
  { id: 'jumpWings', level: 1, th: 'กระโดดกางแขน', en: 'Flying Jump', icon: '🦅', side: 'LR', legs: true, use: ['jump', 'uaL', 'uaR', 'faL', 'faR'], main: ['jump'],
    keys: [P({ jump: 0.22, uaL: 90, faL: 90, uaR: 90, faR: 90 })] },
  { id: 'jumpParty', level: 2, th: 'กระโดดชูแขนสลับ', en: 'Party Jumps', icon: '🥳', side: 'LR', legs: true, use: ['jump', 'uaL', 'uaR'], main: ['jump'],
    keys: [1, 0, 1].map((l) => P(l ? { jump: 0.2, uaL: 165, faL: 175, uaR: 40, faR: 40 } : { jump: 0.2, uaR: 165, faR: 175, uaL: 40, faL: 40 })) },
  { id: 'hopTravel', level: 2, th: 'กระโดดซ้ายที ขวาที', en: 'Bunny Hops', icon: '🐇', side: 'LR', legs: true, use: ['jump', 'moveX'],
    keys: [1, -1].map((d) => P({ jump: 0.2, moveX: d * 0.55, uaL: 90, faL: 180, uaR: 90, faR: 180 })) },
  // more arms
  { id: 'lShapeL', level: 1, th: 'ซ้ายชี้ฟ้า ขวาชี้ข้าง', en: 'Big L', icon: '📐', side: 'LR', use: ARM,
    keys: [P({ uaL: 172, faL: 178, uaR: 90, faR: 90 })] },
  { id: 'lShapeR', level: 1, th: 'ขวาชี้ฟ้า ซ้ายชี้ข้าง', en: 'Big L', icon: '📐', side: 'LR', use: ARM,
    keys: [P({ uaR: 172, faR: 178, uaL: 90, faL: 90 })] },
  { id: 'crown', level: 1, th: 'ทำหลังคาเหนือหัว', en: 'Roof Top', icon: '🏠', side: 'LR', use: ARM,
    keys: [P({ uaL: 125, faL: 210, uaR: 125, faR: 210 })] },
  { id: 'pump', level: 1, th: 'ดันแขนขึ้นลง', en: 'Raise the Roof', icon: '🙌', side: 'LR', use: ARM, quick: true,
    keys: [1, 0, 1, 0].map((up) => P(up ? { uaL: 155, faL: 170, uaR: 155, faR: 170 } : { uaL: 75, faL: 165, uaR: 75, faR: 165 })) },
];

export const MOVE_BY_ID = Object.fromEntries(MOVES.map((m) => [m.id, m]));
export const LEG_FEATURES = [...LEG, 'crouch', 'jump'];

export function mirrorPose(p) {
  return { ...p, uaL: p.uaR, faL: p.faR, uaR: p.uaL, faR: p.faL,
    thL: p.thR, shL: p.shR, thR: p.thL, shR: p.shL, sway: -(p.sway || 0), hipX: -(p.hipX || 0), headX: -(p.headX || 0), moveX: -(p.moveX || 0) };
}

export function lerpPose(a, b, t) {
  const o = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[k] || 0, y = b[k] || 0;
    o[k] = x + (y - x) * t;
  }
  return o;
}
