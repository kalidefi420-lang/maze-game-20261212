// WebAudio synth SFX. Starts muted; M (or the SOUND button) unmutes.
// Pitch is nudged ±10% per play so repeats never sound stamped-out.
let ctx = null;
export const audio = {
  muted: true,
  toggle() {
    this.muted = !this.muted;
    if (!this.muted && !ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; } }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return this.muted;
  },
  tone(freq, dur = 0.12, type = 'sine', gain = 0.08, slide = 0) {
    if (this.muted || !ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq * (0.95 + Math.random() * 0.1), t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  },
  play(type, data = {}) {
    switch (type) {
      case 'mote': this.tone(660 + (data.chain || 1) * 90, 0.14, 'sine', 0.09, 220); break;
      case 'key': this.tone(880, 0.16, 'triangle', 0.1); setTimeout(() => this.tone(1320, 0.18, 'triangle', 0.09), 70); break;
      case 'door': this.tone(220, 0.35, 'triangle', 0.12, 180); break;
      case 'locked': case 'bump': this.tone(140, 0.09, 'square', 0.045); break;
      case 'shears': this.tone(1500, 0.07, 'square', 0.05, -900); break;
      case 'flare': this.tone(500, 0.4, 'sawtooth', 0.06, 900); break;
      case 'dash': this.tone(320, 0.16, 'sine', 0.07, 380); break;
      case 'hurt': this.tone(200, 0.3, 'sawtooth', 0.11, -120); break;
      case 'shrine': case 'relic': [523, 659, 784].forEach((f, i) => setTimeout(() => this.tone(f, 0.22, 'triangle', 0.09), i * 80)); break;
      case 'spotted': this.tone(980, 0.2, 'square', 0.06, -300); break;
      case 'clear': case 'win': [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, 0.3, 'triangle', 0.1), i * 110)); break;
      case 'over': [392, 330, 262].forEach((f, i) => setTimeout(() => this.tone(f, 0.35, 'triangle', 0.09), i * 160)); break;
      case 'compass': this.tone(740, 0.18, 'sine', 0.07, 160); break;
      case 'chalk': this.tone(1100, 0.05, 'square', 0.03); break;
    }
  },
};
