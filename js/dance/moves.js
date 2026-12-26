// Move library. Every pose is written in the PLAYER's anatomical left/right.
// Limb angle = degrees in the frontal plane: 0 = hanging down, 90 = out to that side,
// 180 = straight up, negative = across the body. Only the coach renderer mirrors (mirrorPose).

export const RULES_VERSION = 1;

export const NEUTRAL = Object.freeze({
  uaL: 10, faL: 10, uaR: 10, faR: 10,   // upper arm / forearm
  thL: 4, shL: 3, thR: 4, shR: 3,       // thigh / shin
  crouch: 0, jump: 0, hands: 1.6,       // crouch, hip rise (torso lengths), wrist gap (shoulder widths)
  hipX: 0, headX: 0,                    // hips / head pushed to the player's left (+) or right (-), in torso lengths
});

const P = (o = {}) => ({ ...NEUTRAL, ...o });
const ARM = ['uaL', 'faL', 'uaR', 'faR'];
const LEG = ['thL', 'shL', 'thR', 'shR'];

const clapOpen = P({ uaL: 70, faL: 80, uaR: 70, faR: 80, hands: 3.4 });
const clapShut = P({ uaL: 25, faL: -75, uaR: 25, faR: -75, hands: 0.2, fwd: 55 });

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
  { id: 'jump', level: 3, th: 'กระโดด', en: 'Jump', icon: '⬆️', side: 'LR', legs: true, use: ['jump'],
    keys: [P({ jump: 0.22, uaL: 140, faL: 150, uaR: 140, faR: 150 })] },
  { id: 'kickL', level: 3, th: 'แตะขาซ้ายออกข้าง', en: 'Side Kick Left', icon: '🦵', side: 'L', legs: true, use: ['thL', 'shL', 'uaL', 'uaR'], main: ['thL', 'shL'],
    keys: [P({ thL: 48, shL: 48, uaL: 90, faL: 90, uaR: 90, faR: 90 })] },
  { id: 'kickR', level: 3, th: 'แตะขาขวาออกข้าง', en: 'Side Kick Right', icon: '🦵', side: 'R', legs: true, use: ['thR', 'shR', 'uaL', 'uaR'], main: ['thR', 'shR'],
    keys: [P({ thR: 48, shR: 48, uaL: 90, faL: 90, uaR: 90, faR: 90 })] },
  { id: 'armWave', level: 3, th: 'โบกคลื่นแขน', en: 'Arm Wave', icon: '🌊', side: 'LR', use: ARM,
    keys: [P({ uaL: 90, faL: 165, uaR: 90, faR: 20 }), P({ uaL: 90, faL: 20, uaR: 90, faR: 165 }),
           P({ uaL: 90, faL: 165, uaR: 90, faR: 20 }), P({ uaL: 90, faL: 20, uaR: 90, faR: 165 })] },
  { id: 'hip', level: 3, th: 'ดิสโก้ส่ายตัว', en: 'Disco Sway', icon: '💃', side: 'LR', use: ARM,
    keys: [P({ uaL: 140, faL: 160, uaR: 35, faR: -60, sway: 1 }), P({ uaR: 140, faR: 160, uaL: 35, faL: -60, sway: -1 })] },
];

export const MOVE_BY_ID = Object.fromEntries(MOVES.map((m) => [m.id, m]));
export const LEG_FEATURES = [...LEG, 'crouch', 'jump'];

export function mirrorPose(p) {
  return { ...p, uaL: p.uaR, faL: p.faR, uaR: p.uaL, faR: p.faL,
    thL: p.thR, shL: p.shR, thR: p.thL, shR: p.shL, sway: -(p.sway || 0), hipX: -(p.hipX || 0), headX: -(p.headX || 0) };
}

export function lerpPose(a, b, t) {
  const o = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[k] || 0, y = b[k] || 0;
    o[k] = x + (y - x) * t;
  }
  return o;
}
