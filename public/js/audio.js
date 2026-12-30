// All sound is synthesised here, including a jaunty Skystones tavern jig in D Dorian
// (lute plucks, accordion lead, bass, bodhran and shaker) after the Skylanders pirate-jig mood.
let ctx, out, noise, tune;
export const prefs = { sound: true, music: false };

export function wake() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC(); out = ctx.createDynamicsCompressor(); out.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  if (prefs.music && !tune) startTune();
}
function tone(f, at, len, vol, type = 'sine', to = f) {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
}
function hiss(at, len, vol, from, to, q = 1, type = 'bandpass') {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + at;
  s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + len * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + len + 0.02);
}
// --- music voices (absolute start times for the step sequencer) ---
function voice(f, at, len, vol, type, cutoff, attack = 0.008, detune = 0, glide = 0) {
  const t = at, o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
  o.type = type; o.frequency.setValueAtTime(f, t); if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + len);
  if (detune) o.detune.setValueAtTime(detune, t);
  lp.type = 'lowpass'; lp.frequency.setValueAtTime(cutoff, t);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(vol * 0.72, t + Math.min(len * 0.5, 0.14));
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(lp).connect(g).connect(out); o.start(t); o.stop(t + len + 0.03);
}
const pluck = (f, at, vol) => { voice(f, at, 0.46, vol, 'triangle', 2100, 0.004); voice(f * 2, at, 0.2, vol * 0.28, 'sine', 3200, 0.004); };
const reed = (f, at, vol) => { voice(f, at, 0.27, vol * 0.62, 'sawtooth', 1500, 0.045, -7); voice(f, at, 0.27, vol * 0.6, 'triangle', 1900, 0.03, 6); };
const bass = (f, at) => { voice(f, at, 0.54, 0.14, 'triangle', 420, 0.006); voice(f / 2, at, 0.5, 0.06, 'sine', 240, 0.01); };
const drum = at => { const t = at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(118, t); o.frequency.exponentialRampToValueAtTime(52, t + 0.16); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2); o.connect(g).connect(out); o.start(t); o.stop(t + 0.22); };
const shaker = (at, vol) => {
  const t = at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; s.loop = true; f.type = 'highpass'; f.frequency.setValueAtTime(5200, t);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
  s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + 0.09);
};
const midi = m => 440 * 2 ** ((m - 69) / 12);
const DEG = [62, 64, 65, 67, 69, 71, 72, 74, 76, 77]; // D Dorian, degrees 1..10
// 16 bars of 6/8 in two 8-bar strains: Dm Dm C Dm | Dm G Am Dm || F C Dm Am | F G Am Dm
const CHORDS = {
  Dm: { root: 38, tones: [50, 53, 57, 62] }, C: { root: 36, tones: [48, 52, 55, 60] },
  G: { root: 31, tones: [55, 59, 62, 67] }, Am: { root: 33, tones: [57, 60, 64, 69] }, F: { root: 41, tones: [53, 57, 60, 65] },
};
const BARS = ['Dm', 'Dm', 'C', 'Dm', 'Dm', 'G', 'Am', 'Dm', 'F', 'C', 'Dm', 'Am', 'F', 'G', 'Am', 'Dm'];
const MELODY = [
  [5, 8, 8, 7, 8, 5], [6, 0, 5, 3, 5, 6], [7, 8, 7, 5, 4, 5], [3, 2, 1, 0, 1, 3],
  [5, 5, 8, 8, 7, 6], [5, 4, 5, 6, 8, 6], [7, 6, 5, 8, 7, 5], [4, 3, 2, 1, 2, 0],
  [10, 9, 8, 7, 8, 9], [8, 7, 6, 5, 6, 7], [8, 10, 9, 8, 7, 5], [6, 7, 8, 6, 5, 0],
  [10, 9, 8, 9, 10, 8], [7, 8, 9, 8, 7, 6], [8, 7, 6, 7, 6, 5], [4, 3, 2, 1, 2, 0],
];
const ARP = [0, 1, 2, 3, 2, 1];
function startTune() {
  let step = 0;
  tune = setInterval(() => {
    if (!ctx || ctx.state !== 'running' || document.hidden) return;
    const at = ctx.currentTime + 0.05;
    const bar = Math.floor(step / 6) % 16, beat = step % 6, chord = CHORDS[BARS[bar]];
    if (beat === 0 || beat === 3) { bass(midi(chord.root), at); drum(at); }
    pluck(midi(chord.tones[ARP[beat]]), at, beat === 0 ? 0.062 : 0.042);
    if (beat === 1 || beat === 2 || beat === 4 || beat === 5) shaker(at, beat === 4 ? 0.034 : 0.022);
    const deg = MELODY[bar][beat];
    if (deg) reed(midi(DEG[deg - 1]), at, 0.085);
    step++;
  }, 205);
}
const play = fn => (...a) => { if (prefs.sound && ctx && ctx.state === 'running') fn(...a); };
export const sfx = {
  // crystal chime as a stone is lifted from the hand
  lift: play(() => { tone(880, 0, 0.07, 0.1, 'sine', 1320); tone(1320, 0.035, 0.12, 0.07, 'triangle', 1760); }),
  // stone scraping round a quarter-turn
  turn: play(() => { hiss(0, 0.09, 0.14, 1800, 700, 2.2); tone(240, 0.05, 0.07, 0.14, 'triangle', 150); }),
  // weighty stone clack on the board
  press: play(() => { tone(130, 0, 0.22, 0.72, 'sine', 50); hiss(0, 0.06, 0.36, 1700, 320, 1); tone(560, 0, 0.05, 0.16, 'triangle', 220); hiss(0.01, 0.05, 0.2, 3200, 2400, 3); }),
  // a captured stone flips with a bright crystal shing
  roll: play(i => { const f = 660 * [1, 1.122, 1.26, 1.498][i % 4]; hiss(0, 0.34, 0.26, 420, 3000, 1.4); tone(f, 0.22, 0.24, 0.16, 'triangle', f * 1.5); tone(f * 2, 0.26, 0.18, 0.06, 'sine'); }),
  // dull knock on stone
  nope: play(() => { tone(170, 0, 0.09, 0.22, 'square', 110); tone(85, 0, 0.11, 0.22, 'sine', 60); }),
  // two-note golden chime
  yourTurn: play(() => { tone(659.3, 0, 0.14, 0.09, 'triangle', 659.3); tone(880, 0.11, 0.26, 0.08, 'triangle', 880); }),
  // bright rising fanfare
  win: play(() => { [587.3, 740, 880, 1174.7, 1480].forEach((f, i) => { tone(f, i * 0.1, 0.44, 0.2, 'triangle'); tone(f / 2, i * 0.1, 0.44, 0.11); tone(f * 2, i * 0.1, 0.2, 0.04, 'sine'); }); }),
  // falling phrase
  lose: play(() => { [440, 392, 349.2, 293.7].forEach((f, i) => { tone(f, i * 0.16, 0.46, 0.19, 'triangle'); tone(f / 2, i * 0.16, 0.46, 0.08, 'sine'); }); }),
};
export function setMusic(on) { prefs.music = on; if (!on && tune) { clearInterval(tune); tune = null; } else if (on) wake(); }
