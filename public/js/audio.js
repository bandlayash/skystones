// All sound is synthesised here, including the slow workshop tune.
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
function hiss(at, len, vol, from, to, q = 1) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + at;
  s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.Q.value = q;
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + len * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + len + 0.02);
}
const play = fn => (...a) => { if (prefs.sound && ctx && ctx.state === 'running') fn(...a); };
export const sfx = {
  lift: play(() => { tone(330, 0, 0.06, 0.12, 'triangle', 420); }),
  turn: play(() => { hiss(0, 0.07, 0.12, 2400, 1200, 2); tone(260, 0.03, 0.06, 0.12, 'triangle', 200); }),
  press: play(() => { tone(150, 0, 0.2, 0.7, 'sine', 48); hiss(0, 0.05, 0.35, 1500, 400); tone(620, 0, 0.05, 0.12, 'triangle', 300); }),
  roll: play(i => { hiss(0, 0.36, 0.3, 500, 2600, 1.4); tone(300 + i * 60, 0.26, 0.16, 0.2, 'triangle', 420 + i * 80); }),
  nope: play(() => { tone(170, 0, 0.09, 0.2, 'square', 130); }),
  yourTurn: play(() => { tone(587, 0, 0.12, 0.1, 'triangle'); }),
  win: play(() => { [392, 494, 587, 740, 988].forEach((f, i) => { tone(f, i * 0.1, 0.42, 0.22, 'triangle'); tone(f / 2, i * 0.1, 0.42, 0.12); }); }),
  lose: play(() => { [392, 349, 294, 233].forEach((f, i) => tone(f, i * 0.16, 0.45, 0.2, 'triangle')); }),
};
function startTune() {
  const scale = [196, 220, 261.6, 293.7, 349.2, 392, 440, 523.3]; let step = 0, at = 3;
  tune = setInterval(() => {
    if (!ctx || ctx.state !== 'running' || document.hidden) return;
    if (step % 8 === 0) tone([98, 73.4, 87.3, 110][(step / 8) % 4], 0, 1.8, 0.09);
    if (Math.random() < (step % 2 ? 0.35 : 0.75)) { at = Math.max(0, Math.min(7, at + Math.floor(Math.random() * 5) - 2)); tone(scale[at], 0, 0.7, 0.05, 'triangle'); }
    step++;
  }, 330);
}
export function setMusic(on) { prefs.music = on; if (!on && tune) { clearInterval(tune); tune = null; } else if (on) wake(); }
