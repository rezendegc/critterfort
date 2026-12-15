// Tiny synthesized sound effects (WebAudio, no files).
let ac = null, muted = localStorage.getItem('cf_mute') === '1';
const last = {};
export const isMuted = () => muted;
export function setMute(v) { muted = v; localStorage.setItem('cf_mute', v ? '1' : '0'); }
function tone(f0, f1, dur, type = 'square', vol = .06, delay = 0) {
  const t = ac.currentTime + delay;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + .02);
}
const SFX = {
  place: () => { tone(300, 600, .08); tone(600, 900, .08, 'square', .05, .07); },
  up: () => { tone(400, 800, .1, 'triangle', .08); tone(800, 1200, .12, 'triangle', .07, .08); },
  lvl: () => { [523, 659, 784].forEach((f, i) => tone(f, f, .09, 'square', .05, i * .07)); },
  evolve: () => { [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, f * 1.01, .14, 'square', .06, i * .09)); },
  wave: () => { tone(220, 330, .15, 'sawtooth', .05); tone(330, 440, .2, 'sawtooth', .05, .14); },
  leak: () => tone(300, 90, .25, 'sawtooth', .07),
  pop: () => tone(900, 300, .06, 'square', .025),
  sell: () => tone(800, 400, .12, 'triangle', .07),
  boss: () => { tone(110, 80, .6, 'sawtooth', .08); tone(165, 120, .6, 'sawtooth', .05); },
  win: () => { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, f, .13, 'square', .06, i * .11)); },
  lose: () => { [392, 330, 262, 196].forEach((f, i) => tone(f, f * .97, .2, 'triangle', .08, i * .18)); },
  freeze: () => tone(1800, 600, .3, 'triangle', .05),
  click: () => tone(700, 700, .03, 'square', .03),
};
export function sfx(name) {
  if (muted) return;
  try {
    if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    const now = performance.now(); if (last[name] && now - last[name] < 60) return; last[name] = now;
    SFX[name] && SFX[name]();
  } catch (e) { }
}
