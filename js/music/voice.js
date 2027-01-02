// Spoken cheers while dancing, and the winner's name, read aloud by the device's own
// text-to-speech voice. Nothing is recorded; a device without a voice still shows the words.
import { state } from '../economy/store.js';

// ----- what to say, and when (no DOM, no sound) -----
// every line is a pair: Thai, English
const GOOD = [['ดีมาก!', 'Very good!'], ['เจ๋งมาก!', 'Awesome!'], ['เต้นเก่งมาก!', 'Great dancing!'], ['เยี่ยมไปเลย!', 'Fantastic!'],
  ['แบบนี้แหละ!', "That's it!"], ['เต้นต่อไปเลย!', 'Keep dancing!'], ['เก่งสุด ๆ!', 'You rock!']];
const GREAT = [['สุดยอด!', 'Amazing!'], ['เป๊ะมาก!', 'Perfect!'], ['สเต็ปไฟ!', 'Hot steps!'], ['สเต็ปเทพ!', 'Super steps!']];
const COMBO = { 5: ['สเต็ปดีมาก!', 'Nice moves!'], 10: ['สเต็ปไฟลุก!', "You're on fire!"], 20: ['สเต็ปเทพ!', 'Dance master!'],
  30: ['หยุดไม่อยู่แล้ว!', 'Unstoppable!'], 50: ['ระดับตำนาน!', 'Legendary!'], 100: ['แชมป์ตัวจริง!', 'Dance superstar!'] };
const GAP = 6, COMBO_GAP = 2.5; // seconds between two cheers, so the voice never covers the song

/** A name the voice can read: no emoji or symbols. A player who typed no name gives ''. */
export function spokenName(name) {
  const text = String(name || '').replace(/[^\p{L}\p{M}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();
  return /^ผู้เล่น \d$/.test(text) ? '' : text;
}
const polite = (name) => (/^(คุณ|น้อง|พี่)/.test(name) ? name : `คุณ${name}`);

/** Decides which beats earn a cheer. next() returns { th, en, first } or null. */
export function createCheer({ name = '', random = Math.random } = {}) {
  const who = spokenName(name);
  let last = -Infinity, run = 0, said = 0, before = '';
  return {
    /** time: seconds on any steady clock. good: this beat was right. great: almost perfect. combo: beats in a row. */
    next({ time, good, great = false, combo = 0 }) {
      if (!good) { run = 0; return null; }
      run++;
      const big = COMBO[combo];
      if (time - last < (big ? COMBO_GAP : GAP) || !(big || great || run >= 2)) return null;
      const list = (great ? GREAT : GOOD).filter(([th]) => th !== before);
      let [th, en] = big || list[Math.floor(random() * list.length)];
      before = th; last = time; run = 0; said++;
      if (who && said % 3 === 0) { th = `${th} ${polite(who)}!`; if (/^[\w ]+$/.test(who)) en = `${en} ${who}!`; }
      return { th, en, first: said % 2 ? 'th' : 'en' }; // takes turns: Thai, English, Thai…
    },
  };
}

/** What to announce for a finished match; rank comes from match.ranking(). */
export function winnerLine(rank) {
  const winners = rank.filter((p) => p.place === 1);
  const top = winners[0]?.summary;
  if (!top?.valid || !top.percent) return { th: 'รอบนี้ยังไม่มีผู้ชนะ มาลองกันใหม่นะ', en: 'No winner this time. Let us try again!', first: 'th' };
  const names = winners.map((p) => {
    const name = spokenName(p.name), number = String(p.name).replace(/\D/g, '');
    return name ? [polite(name), name] : number ? [`ผู้เล่นหมายเลข ${number}`, `player number ${number}`] : ['คนเก่งของเรา', 'our star'];
  });
  const th = names.map((n) => n[0]).join(' กับ '), en = names.map((n) => n[1]).join(' and ');
  const tie = winners.length > 1;
  return { th: `${tie ? 'เสมอกัน! ' : ''}ผู้ชนะคือ ${th}! ยินดีด้วย!`, first: 'th',
    // an English voice cannot read a name written in Thai
    en: !/^[\w ]+$/.test(en) ? 'We have a winner! Congratulations!' : tie ? `It is a tie! The winners are ${en}! Congratulations!` : `The winner is ${en}! Congratulations!` };
}

// ----- the voice -----
const synth = window.speechSynthesis;
export const supported = !!synth && 'SpeechSynthesisUtterance' in window;
const on = () => supported && state().settings.voice !== false;
if (supported) synth.getVoices(); // asks the browser to load its list early

const NICE = /samantha|ava|allison|aria|jenny|zira|karen|moira|google us/i; // some devices list joke voices first
function voiceFor(lang) {
  const list = synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang));
  const score = (v) => (v.localService ? 4 : 0) + (/premium|enhanced|natural/i.test(v.name) ? 2 : 0) + (NICE.test(v.name) ? 3 : 0) + (v.default ? 1 : 0) + (/us$/i.test(v.lang) ? 2 : 0);
  return list.sort((a, b) => score(b) - score(a))[0] || null;
}

let request = 0; // a newer announcement, or leaving the screen, cancels one still waiting to start
let current = null; // kept here: some browsers drop an utterance nobody holds, and its end event with it
function utter(line, onstart) {
  return new Promise((resolve) => {
    const order = line.first === 'en' ? ['en', 'th'] : ['th', 'en'];
    const known = synth.getVoices().length > 0; // an empty list does not always mean there is no voice
    const lang = known ? order.find(voiceFor) : order[0];
    if (!lang) { resolve(false); return; }
    const u = current = new SpeechSynthesisUtterance(line[lang]);
    u.lang = lang === 'th' ? 'th-TH' : 'en-US';
    u.voice = voiceFor(lang);
    u.rate = 1.1; u.pitch = 1.25; u.volume = 1;
    let limit = setTimeout(() => done(false), 2500); // a blocked voice may never answer
    const done = (ok) => { clearTimeout(limit); if (current === u) { current = null; if (!ok) synth.cancel(); } resolve(ok); };
    u.onstart = () => { clearTimeout(limit); limit = setTimeout(() => done(true), 12000); onstart?.(line[lang]); };
    u.onend = () => done(true);
    u.onerror = () => done(false);
    synth.resume(); synth.speak(u);
  });
}

let unlocked = false;
/** Call from a tap: phones only speak later if they were allowed to during a tap. */
export function unlock() {
  if (!on() || unlocked) return;
  unlocked = true;
  const u = new SpeechSynthesisUtterance(' '); u.volume = 0;
  synth.speak(u);
}

/** A short cheer. Skipped while another one is still being spoken, so they never pile up. */
export function cheer(line, onstart) {
  if (on() && !current) utter(line, onstart);
}

/** An announcement: stops any cheer first. Resolves when it is over, or at once if this device cannot speak. */
export async function announce(line) {
  if (!on()) return false;
  const mine = ++request;
  if (current || synth.speaking) { current = null; synth.cancel(); await new Promise((r) => setTimeout(r, 80)); }
  return mine === request ? utter(line) : false;
}

export function stop() { request++; if (supported && current) { current = null; synth.cancel(); } }
