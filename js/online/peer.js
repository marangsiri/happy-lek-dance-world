// Connects the devices with PeerJS (WebRTC). The public PeerJS server only introduces them to
// each other; the game messages then go device to device (or through its relay on strict networks).
const SRC = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
const SRI = 'sha384-nlUQ8ZqCbvStErob+biJNzSgltf6urV3VGqhfIfzhmg9RXmpeRm76ELw0pYnKlTR';
const PREFIX = 'hl-dance-party-';

let loading = null;
function library() {
  loading ||= new Promise((resolve, reject) => {
    if (window.Peer) return resolve(window.Peer);
    const s = document.createElement('script');
    s.src = SRC; s.integrity = SRI; s.crossOrigin = 'anonymous';
    s.onload = () => resolve(window.Peer);
    s.onerror = () => { loading = null; s.remove(); reject(new Error('โหลดระบบออนไลน์ไม่ได้ ตรวจอินเทอร์เน็ต')); };
    document.head.appendChild(s);
  });
  return loading;
}

function open(Peer, id) {
  return new Promise((resolve, reject) => {
    const peer = id ? new Peer(id) : new Peer();
    const limit = setTimeout(() => { peer.destroy(); reject(new Error('เชื่อมต่อไม่สำเร็จ ลองใหม่อีกครั้ง')); }, 15000);
    let opened = false;
    peer.on('open', () => { clearTimeout(limit); opened = true; resolve(peer); });
    // Only a failure to connect at all is fatal. Later errors (screen locked, Wi-Fi to mobile) are
    // blips on the introduction server: the device-to-device links keep working, so keep them.
    peer.on('error', (err) => { if (opened) return; clearTimeout(limit); peer.destroy(); reject(err); });
    peer.on('disconnected', () => { if (opened) setTimeout(() => { if (!peer.destroyed && peer.disconnected) peer.reconnect(); }, 1000); });
  });
}

function wrap(peer, code) {
  const links = new Map();
  let data = () => {}, closed = () => {};
  return {
    code,
    add(key, conn) {
      links.set(key, conn);
      conn.on('data', (msg) => data(key, msg));
      const end = () => { if (links.get(key) === conn) { links.delete(key); closed(key); } };
      conn.on('close', end); conn.on('error', end);
    },
    send(key, msg) {
      const c = links.get(key);
      if (!c) return;
      if (c.open) c.send(msg); else c.once('open', () => c.send(msg));
    },
    onData(fn) { data = fn; }, onClose(fn) { closed = fn; },
    close() { peer.destroy(); },
  };
}

export async function hostTransport() {
  const Peer = await library();
  for (let attempt = 0; attempt < 4; attempt++) {
    const code = String(Math.floor(10000 + Math.random() * 90000));
    try {
      const peer = await open(Peer, PREFIX + code);
      const t = wrap(peer, code);
      peer.on('connection', (conn) => t.add(conn.peer, conn));
      return t;
    } catch (err) { if (err.type !== 'unavailable-id') throw new Error('สร้างห้องไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่'); }
  }
  throw new Error('สร้างห้องไม่สำเร็จ ลองใหม่อีกครั้ง');
}

export async function joinTransport(code) {
  const Peer = await library();
  const peer = await open(Peer);
  const conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
  const t = wrap(peer, code);
  t.add('host', conn);
  await new Promise((resolve, reject) => {
    const fail = (m) => { clearTimeout(limit); peer.destroy(); reject(new Error(m)); };
    const limit = setTimeout(() => fail('เข้าห้องไม่สำเร็จ ลองใหม่ หรือให้ทุกเครื่องใช้ Wi-Fi เดียวกัน'), 20000);
    const broke = (err) => fail(err.type === 'peer-unavailable' ? 'ไม่พบห้องรหัสนี้ ตรวจรหัสอีกครั้ง' : 'เข้าห้องไม่สำเร็จ ตรวจอินเทอร์เน็ต');
    conn.once('open', () => { clearTimeout(limit); peer.off('error', broke); resolve(); });
    peer.on('error', broke);
  });
  return t;
}
