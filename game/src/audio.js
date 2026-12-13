// Tiny WebAudio synth: every sound is two oscillators and an envelope.
// Starts muted (autoplay policy and good manners); M wakes it up.
export function makeAudio() {
  return { ctx: null, muted: true, step: 0 };
}

function tone(audio, freq, dur, type = 'sine', gain = 0.08, slideTo = null, delay = 0) {
  if (audio.muted || !audio.ctx) return;
  const t = audio.ctx.currentTime + delay;
  const osc = audio.ctx.createOscillator();
  const amp = audio.ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(audio.ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export function toggleMute(audio) {
  audio.muted = !audio.muted;
  if (!audio.muted && !audio.ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audio.ctx = new AC();
  }
  if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
  return audio.muted;
}

export function sfx(audio, kind, n = 1) {
  audio.step++;
  const wobble = 1 + ((audio.step % 5) - 2) * 0.03; // pitch variety, no dice
  switch (kind) {
    case 'step': tone(audio, 210 * wobble, 0.05, 'triangle', 0.015); break;
    case 'bump': tone(audio, 110, 0.09, 'square', 0.03, 80); break;
    case 'key': tone(audio, 880, 0.12, 'sine', 0.07); tone(audio, 1318, 0.18, 'sine', 0.07, null, 0.08); break;
    case 'door': tone(audio, 196, 0.3, 'triangle', 0.09, 392); tone(audio, 784, 0.22, 'sine', 0.06, null, 0.16); break;
    case 'locked': tone(audio, 164, 0.14, 'square', 0.04, 130); break;
    case 'firefly': tone(audio, 660 * Math.pow(1.122, n), 0.16, 'sine', 0.07, 990 * Math.pow(1.122, n)); break;
    case 'chalk': tone(audio, 1400 * wobble, 0.05, 'triangle', 0.03, 900); break;
    case 'shears': tone(audio, 2400, 0.07, 'sawtooth', 0.035, 700); tone(audio, 1800, 0.09, 'sawtooth', 0.03, 500, 0.09); break;
    case 'flare': tone(audio, 520, 0.4, 'sawtooth', 0.05, 1560); break;
    case 'compass': tone(audio, 1046, 0.2, 'sine', 0.05, 1568); break;
    case 'shrine': [523, 659, 784].forEach((f, i) => tone(audio, f, 0.24, 'sine', 0.06, null, i * 0.09)); break;
    case 'hurt': tone(audio, 320, 0.28, 'sawtooth', 0.08, 90); break;
    case 'clear': [523, 659, 784, 1046].forEach((f, i) => tone(audio, f, 0.3, 'triangle', 0.08, null, i * 0.11)); break;
    case 'win': [523, 659, 784, 1046, 1318].forEach((f, i) => tone(audio, f, 0.42, 'triangle', 0.09, null, i * 0.13)); break;
    case 'over': [392, 330, 262, 196].forEach((f, i) => tone(audio, f, 0.4, 'triangle', 0.08, null, i * 0.16)); break;
    default: break;
  }
}
