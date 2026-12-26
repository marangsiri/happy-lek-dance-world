// One camera + one pose model for the whole app. Frames are analysed on the device only:
// nothing is recorded, drawn to a saved canvas, or sent anywhere.
const VERSION = '0.10.14';
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}`;
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

let landmarker = null, stream = null, video = null, token = 0, running = false, listener = null, lastRun = 0, cost = 0, slow = 0, cpuOnly = false, lastTs = 0, lost = null, errors = 0;

async function loadModel() {
  if (landmarker) return landmarker;
  const vision = await import(`${CDN}/vision_bundle.mjs`);
  const files = await vision.FilesetResolver.forVisionTasks(`${CDN}/wasm`);
  const make = (delegate) => vision.PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numPoses: 1 });
  try { landmarker = await make(cpuOnly ? 'CPU' : 'GPU'); } catch { landmarker = await make('CPU'); }
  return landmarker;
}

// Some computers accept the GPU and then run it in software, taking over half a second a frame:
// change to the CPU engine once, keeping the old one if the new one will not load.
function useCPU() {
  const old = landmarker;
  cpuOnly = true; landmarker = null;
  loadModel().then(() => old.close(), () => { landmarker = old; });
}

export function stop() {
  token++; running = false; listener = null;
  if (stream) stream.getTracks().forEach((t) => t.stop());
  stream = null;
  if (video) { video.srcObject = null; video.remove(); video = null; }
  document.body.classList.remove('camera-on');
}

export function onLost(fn) { lost = fn; }
function lose() { if (stream) { stop(); lost?.(); } }

export const isOn = () => !!stream;
export const element = () => video;
export const aspect = () => (video && video.videoWidth ? video.videoWidth / video.videoHeight : 4 / 3);
export function onFrame(fn) { listener = fn; }

export async function start() {
  // re-entering a screen detaches the <video>, which pauses it
  if (stream && video) { await video.play().catch(() => {}); return video; }
  const mine = ++token;
  const got = await navigator.mediaDevices.getUserMedia({
    audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } });
  // the player may have left the screen while the permission prompt was open
  if (mine !== token) { got.getTracks().forEach((t) => t.stop()); throw new Error('cancelled'); }
  stream = got;
  document.body.classList.add('camera-on');
  got.getVideoTracks()[0].addEventListener('ended', () => { if (mine === token) lose(); });
  video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.autoplay = true; video.className = 'cam';
  video.srcObject = got;
  try {
    await video.play();
    await loadModel();
  } catch (err) { if (mine === token) stop(); throw err; }
  if (mine !== token) throw new Error('cancelled');
  running = true;
  loop(mine);
  return video;
}

function loop(mine) {
  const step = (now, meta) => {
    if (!running || mine !== token || !video) return;
    // about 24 inferences per second at most; late frames are skipped, never queued
    // on a slow computer, always leave a gap for drawing the game
    if (landmarker && video.readyState >= 2 && performance.now() - lastRun >= Math.max(40 - cost, Math.min(cost, 80))) {
      const captured = meta?.captureTime ?? meta?.expectedDisplayTime ?? now;
      const ts = Math.max(lastTs + 1, Math.round(now));
      lastTs = ts;
      try {
        const t0 = performance.now();
        const res = landmarker.detectForVideo(video, ts);
        lastRun = performance.now();
        cost = lastRun - t0;
        slow = cost > 300 ? slow + 1 : 0;
        if (slow >= 6 && !cpuOnly) useCPU();
        errors = 0;
        listener?.(res.landmarks?.[0] || null, Math.min(captured, performance.now()));
      } catch (err) { console.warn('pose', err); lastRun = performance.now(); if (++errors > 30) { landmarker = null; lose(); return; } }
    }
    schedule();
  };
  const schedule = () => {
    if (!video) return;
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(step);
    else requestAnimationFrame((n) => step(n));
  };
  schedule();
}

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
export function drawSkeleton(canvas, lm, tint = null) {
  const w = canvas.width = canvas.clientWidth, h = canvas.height = canvas.clientHeight;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, w, h);
  if (!lm || !video?.videoWidth) return;
  // same "contain" fit as the video element
  const s = Math.min(w / video.videoWidth, h / video.videoHeight);
  const vw = video.videoWidth * s, vh = video.videoHeight * s;
  const at = (i) => [(w - vw) / 2 + lm[i].x * vw, (h - vh) / 2 + lm[i].y * vh];
  g.lineWidth = tint ? 9 : 5; g.lineCap = 'round';
  for (const [a, b] of BONES) {
    if ((lm[a].visibility ?? 1) < 0.5 || (lm[b].visibility ?? 1) < 0.5) continue;
    g.strokeStyle = tint || (a % 2 && b % 2 ? '#2ee6ff' : a % 2 || b % 2 ? '#ffffff' : '#ff4fa3'); // cyan = left, pink = right
    g.beginPath(); g.moveTo(...at(a)); g.lineTo(...at(b)); g.stroke();
  }
}

window.addEventListener('pagehide', lose);
