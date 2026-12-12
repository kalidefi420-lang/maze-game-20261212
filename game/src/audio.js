// WebAudio synth only — no audio files. Sound wakes on the first real
// gesture (autoplay rules), every blip is pitch-jittered so repeats never
// sound stamped out, and M mutes the whole hedge.

let ctx = null;
let muted = false;

export function wakeAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (AC) ctx = new AC();
}
export function toggleMute() { muted = !muted; return muted; }
export function isMuted() { return muted; }

function tone(freq, seconds, { type = 'sine', gain = 0.12, slideTo = null, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.02);
}
const jitter = (f) => f * (0.9 + Math.random() * 0.2);

export const sfx = {
  step() { tone(jitter(210), 0.07, { type: 'triangle', gain: 0.05, slideTo: 150 }); },
  bump() { tone(jitter(95), 0.09, { type: 'square', gain: 0.04 }); },
  firefly() { tone(880, 0.16, { gain: 0.1 }); tone(1318, 0.22, { gain: 0.09, delay: 0.07 }); },
  key() { tone(1046, 0.14, { type: 'triangle', gain: 0.11 }); tone(1568, 0.2, { type: 'triangle', gain: 0.1, delay: 0.08 }); },
  thorn() { tone(140, 0.28, { type: 'sawtooth', gain: 0.13, slideTo: 55 }); },
  locked() { tone(82, 0.16, { type: 'square', gain: 0.09 }); tone(70, 0.2, { type: 'square', gain: 0.07, delay: 0.09 }); },
  door() { [523, 659, 784].forEach((f, i) => tone(f, 0.24, { type: 'triangle', gain: 0.11, delay: i * 0.09 })); },
  compass() { tone(660, 0.3, { gain: 0.08, slideTo: 990 }); },
  clear() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, { type: 'triangle', gain: 0.11, delay: i * 0.11 })); },
  win() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.42, { type: 'triangle', gain: 0.12, delay: i * 0.13 })); },
  over() { [392, 330, 262].forEach((f, i) => tone(f, 0.4, { type: 'triangle', gain: 0.1, delay: i * 0.18 })); },
};
