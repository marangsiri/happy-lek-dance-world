// Procedural chibi avatar with a shared joint skeleton for all characters.
// Replace with rigged GLB later by keeping the same { group, setPose(pose) } interface.
import * as THREE from 'three';

export const CHARACTERS = {
  star: { name: 'สตาร์', en: 'STAR', theme: 'Pink Pop', color: '#ff4fa3', desc: 'สดใส น่ารัก',
    hair: 0x6b3f2a, style: 'bob', top: 0xff6fb1, shirt: 0xffffff, bottom: 0xffffff, skirt: true, shoe: 0xff5fa8, glasses: true, phonesNeck: 0xff4fa3 },
  mint: { name: 'มิ้นต์', en: 'MINT', theme: 'Sunny Dance', color: '#ffc928', desc: 'มั่นใจ สนุกสนาน',
    hair: 0x5a3422, style: 'long', top: 0xffcc22, shirt: 0x222228, bottom: 0xf4f1ea, skirt: false, shoe: 0xffc21f, bow: 0xffd400 },
  q: { name: 'คิว', en: 'Q', theme: 'Blue Groove', color: '#2e7bff', desc: 'เท่ สุขุม',
    hair: 0x17161c, style: 'short', top: 0x1f46b8, sleeve: 0xf4f6ff, shirt: 0xffffff, bottom: 0x222c4d, skirt: false, shoe: 0x2e6bff, glasses: true, phonesNeck: 0x16161c },
  bass: { name: 'เบส', en: 'BASS', theme: 'Street Hip-Hop', color: '#ff4545', desc: 'ขี้เล่น มีพลัง',
    hair: 0x6e4327, style: 'short', top: 0xe3262f, shirt: 0xffffff, bottom: 0x1d1d22, skirt: false, shoe: 0xe3262f, cap: 0xf7f7f7 },
};

const SKIN = 0xffd2b4;
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });

function mesh(geo, material, parent, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); parent.add(m); return m;
}
const ball = (r) => new THREE.SphereGeometry(r, 28, 20);
const capsule = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 14);
const joint = (parent, x, y, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

export function createAvatar(id) {
  const c = CHARACTERS[id] || CHARACTERS.star;
  const skin = mat(SKIN), hair = mat(c.hair, { roughness: 0.55 }), top = mat(c.top), sleeve = mat(c.sleeve || c.top),
    shirt = mat(c.shirt), bottom = mat(c.bottom), shoe = mat(c.shoe, { roughness: 0.45 }),
    white = mat(0xffffff), black = mat(0x1b1210, { roughness: 0.25 }), mouth = mat(0xd4506a), cheek = mat(0xff8fa3, { transparent: true, opacity: 0.55 });

  const group = new THREE.Group();
  const hips = joint(group, 0, 1.02);
  const spine = joint(hips, 0, 0);
  mesh(capsule(0.2, 0.18), shirt, spine, 0, 0.2, 0, 1, 1, 0.8);
  mesh(capsule(0.225, 0.14), top, spine, 0, 0.31, -0.012, 1.04, 0.95, 0.82);
  mesh(capsule(0.045, 0.18), shirt, spine, 0, 0.27, 0.165, 1, 1, 0.5);
  mesh(new THREE.TorusGeometry(0.175, 0.028, 8, 28), mat(0x232026), spine, 0, 0.05, 0, 1, 0.8, 1).rotation.x = Math.PI / 2;
  mesh(ball(0.19), bottom, hips, 0, -0.02, 0, 1.05, 0.7, 0.85);
  if (c.skirt) mesh(new THREE.CylinderGeometry(0.19, 0.36, 0.28, 22, 1, true), mat(c.bottom, { side: THREE.DoubleSide, flatShading: true }), hips, 0, -0.1);

  // head (big, chibi)
  const neck = joint(spine, 0, 0.53);
  const head = joint(neck, 0, 0.36);
  mesh(ball(0.4), skin, head, 0, 0, 0, 1, 0.95, 0.94);
  for (const s of [-1, 1]) {
    mesh(ball(0.075), white, head, s * 0.145, -0.02, 0.325, 1, 1.15, 0.5);
    mesh(ball(0.052), black, head, s * 0.14, -0.025, 0.36, 1, 1.18, 0.5);
    mesh(ball(0.016), white, head, s * 0.14 + 0.022, 0.005, 0.388);
    mesh(ball(0.05), cheek, head, s * 0.235, -0.13, 0.29, 1.2, 0.7, 0.35);
    mesh(new THREE.TorusGeometry(0.06, 0.012, 6, 12, Math.PI * 0.6), hair, head, s * 0.15, 0.055, 0.36).rotation.z = Math.PI * 0.2;
    mesh(ball(0.065), skin, head, s * 0.39, -0.04, 0);
  }
  mesh(new THREE.TorusGeometry(0.055, 0.014, 8, 16, Math.PI), mouth, head, 0, -0.14, 0.355).rotation.z = Math.PI;

  // hair: skull cap tilted back so the face stays clear, plus fringe
  mesh(new THREE.SphereGeometry(0.425, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.5), hair, head, 0, 0.03, -0.015).rotation.x = -0.42;
  for (let i = -3; i <= 3; i++) mesh(ball(0.1), hair, head, i * 0.092, 0.225 - Math.abs(i) * 0.012 + (i % 2 ? 0.018 : 0), 0.335 - Math.abs(i) * 0.028, 0.85, 0.95, 0.6);
  mesh(ball(0.36), hair, head, 0, 0.02, -0.13, 1.12, 1, 0.85);
  if (c.style === 'bob') for (const s of [-1, 1]) mesh(capsule(0.11, 0.26), hair, head, s * 0.37, -0.14, -0.06, 1, 1, 1.2).rotation.z = s * 0.1;
  if (c.style === 'long') {
    for (const s of [-1, 1]) mesh(capsule(0.1, 0.55), hair, head, s * 0.38, -0.27, -0.09).rotation.z = s * 0.2;
    mesh(capsule(0.19, 0.55), hair, head, 0, -0.22, -0.3, 1.3, 1, 0.7);
    mesh(ball(0.17), hair, head, 0, 0.38, -0.16);
  }
  if (c.style === 'short') for (let i = 0; i < 7; i++) {
    const a = (i / 6 - 0.5) * 2.2;
    mesh(ball(0.12), hair, head, Math.sin(a) * 0.3, 0.3 + Math.cos(a * 2) * 0.04, 0.08 - (i % 2) * 0.14, 1, 0.8, 1);
  }
  if (c.glasses) {
    const frame = mat(0x2a211f, { roughness: 0.3 });
    for (const s of [-1, 1]) mesh(new THREE.TorusGeometry(0.105, 0.013, 8, 28), frame, head, s * 0.14, -0.025, 0.4);
    mesh(new THREE.BoxGeometry(0.07, 0.014, 0.014), frame, head, 0, -0.005, 0.405);
  }
  if (c.bow) {
    const b = mat(c.bow);
    for (const s of [-1, 1]) mesh(new THREE.ConeGeometry(0.12, 0.24, 14), b, head, s * 0.13, 0.5, -0.05).rotation.z = s * Math.PI / 2;
    mesh(ball(0.055), b, head, 0, 0.5, -0.05);
  }
  if (c.cap) {
    const cap = mat(c.cap);
    mesh(new THREE.SphereGeometry(0.445, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.42), cap, head, 0, 0.07, -0.02).rotation.x = -0.25;
    mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.035, 24), cap, head, 0, 0.2, -0.45, 1, 1, 0.8).rotation.x = -0.3;
  }
  if (c.phonesNeck) {
    const p = mat(c.phonesNeck, { roughness: 0.35 });
    mesh(new THREE.TorusGeometry(0.17, 0.026, 8, 30), p, spine, 0, 0.51, 0, 1, 0.9, 1).rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) mesh(ball(0.075), p, spine, s * 0.17, 0.49, 0.07, 0.7, 1, 1);
  }

  // limbs: the avatar's own left side is +x (screen right when facing the viewer)
  const arm = (s) => {
    const shoulder = joint(spine, s * 0.25, 0.43);
    mesh(capsule(0.082, 0.22), sleeve, shoulder, 0, -0.12);
    const elbow = joint(shoulder, 0, -0.26);
    mesh(capsule(0.072, 0.18), sleeve, elbow, 0, -0.09);
    mesh(ball(0.085), skin, elbow, 0, -0.25);
    return { shoulder, elbow };
  };
  const leg = (s) => {
    const hip = joint(hips, s * 0.12, -0.06);
    mesh(capsule(c.skirt ? 0.082 : 0.11, 0.34), c.skirt ? skin : bottom, hip, 0, -0.21);
    const knee = joint(hip, 0, -0.43);
    mesh(capsule(c.skirt ? 0.074 : 0.102, 0.32), c.skirt ? skin : bottom, knee, 0, -0.2);
    if (c.skirt) mesh(capsule(0.082, 0.06), white, knee, 0, -0.33);
    const foot = joint(knee, 0, -0.45);
    mesh(ball(0.13), shoe, foot, 0, 0.02, 0.06, 0.95, 0.75, 1.35);
    mesh(new THREE.CylinderGeometry(0.125, 0.13, 0.045, 20), white, foot, 0, -0.06, 0.06, 0.95, 1, 1.35);
    return { hip, knee, foot };
  };
  const L = arm(1), R = arm(-1), LL = leg(1), RL = leg(-1);
  const rad = THREE.MathUtils.degToRad;

  function setPose(p) {
    const fwd = -rad(p.fwd || 0);
    L.shoulder.rotation.set(fwd, 0, rad(p.uaL)); R.shoulder.rotation.set(fwd, 0, -rad(p.uaR));
    L.elbow.rotation.z = rad(p.faL - p.uaL); R.elbow.rotation.z = -rad(p.faR - p.uaR);
    LL.hip.rotation.z = rad(p.thL); RL.hip.rotation.z = -rad(p.thR);
    LL.knee.rotation.z = rad(p.shL - p.thL); RL.knee.rotation.z = -rad(p.shR - p.thR);
    const crouch = p.crouch || 0, sway = p.sway || 0;
    // knees bend towards the viewer when crouching
    const bend = crouch * 3.2;
    LL.hip.rotation.x = RL.hip.rotation.x = -bend * 0.7;
    LL.knee.rotation.x = RL.knee.rotation.x = bend * 1.4;
    LL.foot.rotation.x = RL.foot.rotation.x = -bend * 0.7;
    hips.position.y = 1.02 - crouch * 0.75 + (p.jump || 0) * 1.3;
    hips.position.x = sway * 0.07;
    hips.rotation.z = -sway * 0.08;
    spine.rotation.z = sway * 0.12;
    neck.rotation.z = -sway * 0.06;
  }

  setPose({ uaL: 12, faL: 16, uaR: 12, faR: 16, thL: 4, shL: 2, thR: 4, shR: 2 });
  return { group, setPose, id, info: c };
}

export function disposeObject(obj) {
  obj.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
}
