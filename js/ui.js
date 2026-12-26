export const $ = (s, root = document) => root.querySelector(s);

// Text children are always inserted as text nodes (never HTML).
export function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  for (const c of [].concat(children)) if (c != null) node.append(c);
  return node;
}

export const button = (label, onclick, cls = '', props = {}) =>
  el('button', { type: 'button', class: `btn ${cls}`, onclick, ...props }, label);

export function confetti(host, n = 60) {
  if (document.body.classList.contains('reduce')) return;
  const colors = ['#ff4fa3', '#2ee6ff', '#ffd23f', '#2e7bff', '#ffffff'];
  for (let i = 0; i < n; i++) {
    const p = el('i', { class: 'confetti', style: `left:${Math.random() * 100}%;background:${colors[i % 5]};animation-delay:${Math.random() * 0.8}s;animation-duration:${1.8 + Math.random() * 1.6}s` });
    host.append(p);
    setTimeout(() => p.remove(), 4400);
  }
}

export const partyLogo = (cls = '') => el('div', { class: `party ${cls}`, role: 'img', 'aria-label': 'DANCE PARTY' }, [
  el('span', { class: 'crown', 'aria-hidden': 'true' }, '👑'),
  el('b', { class: 'w1', 'aria-hidden': 'true' }, 'DANCE'), ' ',
  el('b', { class: 'w2', 'aria-hidden': 'true' }, 'PARTY'),
]);

export const dancerImg = (id, cls = '') => el('img', { src: `assets/characters/${id}.${id === 'salsa' || id === 'mambo' ? 'png' : 'webp'}`, alt: '', class: cls });
