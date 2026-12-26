// One shared WebGL renderer, re-mounted into whichever screen needs a 3D view.
import * as THREE from 'three';
import { createAvatar, disposeObject } from './avatar.js';

let renderer = null;

export function mountDancer(host, id, { drag = false, pose, spin = false } = {}) {
  try {
    renderer ||= new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch {
    host.textContent = 'อุปกรณ์นี้แสดงภาพ 3D ไม่ได้';
    return { setCharacter() {}, destroy() {} };
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
  camera.position.set(0, 1.42, 5.5); camera.lookAt(0, 1.2, 0);
  scene.add(new THREE.HemisphereLight(0xdfefff, 0x402850, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(2, 4, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(0x2ee6ff, 1.4); rim.position.set(-4, 2, -3); scene.add(rim);
  const rim2 = new THREE.DirectionalLight(0xff4fa3, 1.2); rim2.position.set(4, 1, -2); scene.add(rim2);

  const floor = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.12, 48), new THREE.MeshStandardMaterial({ color: 0x14245e, roughness: 0.35, metalness: 0.4 }));
  floor.position.y = -0.04;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.97, 0.028, 10, 60), new THREE.MeshBasicMaterial({ color: 0x2ee6ff }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.03;
  scene.add(floor, ring);

  let avatar = createAvatar(id); scene.add(avatar.group);
  let turn = 0, dragging = false, lastX = 0, frame = 0, dead = false, poseFn = pose;
  const el = renderer.domElement;
  const down = (e) => { if (!drag) return; dragging = true; lastX = e.clientX; el.setPointerCapture(e.pointerId); };
  const move = (e) => { if (!dragging) return; turn += (e.clientX - lastX) * 0.012; lastX = e.clientX; };
  const up = () => { dragging = false; };
  el.style.touchAction = drag ? 'none' : 'auto';
  el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);

  const size = () => {
    const w = host.clientWidth || 300, h = host.clientHeight || 300;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(size); ro.observe(host); size();

  const tick = (now) => {
    if (dead) return;
    const s = now / 1000;
    if (poseFn) avatar.setPose(poseFn(s));
    if (spin && !dragging) turn += 0.004;
    avatar.group.rotation.y = turn;
    renderer.render(scene, camera);
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);

  return {
    setCharacter(next) { scene.remove(avatar.group); disposeObject(avatar.group); avatar = createAvatar(next); scene.add(avatar.group); },
    setPoseFn(fn) { poseFn = fn; },
    destroy() {
      dead = true; cancelAnimationFrame(frame); ro.disconnect();
      el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
      scene.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
      el.remove();
    },
  };
}
