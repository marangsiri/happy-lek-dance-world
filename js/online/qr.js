// The invite link as a QR code, drawn on this device (the link is not sent to any QR service).
const SRC = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
const SRI = 'sha384-8FWZA6BGMXhsfO+BLtrJK0We6gg5o1JyO8xQm6peWDEUs17ACA5ziE/NIAkl9z2k';

let loading = null;
function library() {
  loading ||= new Promise((resolve, reject) => {
    if (window.qrcode) return resolve(window.qrcode);
    const s = document.createElement('script');
    s.src = SRC; s.integrity = SRI; s.crossOrigin = 'anonymous';
    s.onload = () => resolve(window.qrcode);
    s.onerror = () => { loading = null; s.remove(); reject(new Error('โหลด QR ไม่ได้')); };
    document.head.appendChild(s);
  });
  return loading;
}

export async function qrDataUrl(text) {
  const qr = (await library())(0, 'M');
  qr.addData(text); qr.make();
  return qr.createDataURL(8, 16);
}
