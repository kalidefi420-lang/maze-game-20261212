// WebAudio synth only — no audio files. Starts after the first interaction,
// M mutes, and every blip gets a small deterministic pitch wobble.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.blipCount = 0;
  }

  wake() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.ctx = new AudioCtor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, seconds, { type = 'sine', gain = 0.16, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const start = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    amp.gain.setValueAtTime(gain, start);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(amp).connect(this.master);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  wobble() {
    this.blipCount++;
    return 1 + (((this.blipCount * 37) % 21) - 10) / 100; // ±10%, no unseeded randomness
  }

  play(eventType) {
    if (!this.ctx || this.muted) return;
    const w = this.wobble();
    switch (eventType) {
      case 'step': this.tone(190 * w, 0.07, { type: 'triangle', gain: 0.05 }); break;
      case 'bump': this.tone(90, 0.09, { type: 'square', gain: 0.05 }); break;
      case 'firefly':
        this.tone(1320 * w, 0.18, { gain: 0.14 });
        this.tone(1980 * w, 0.24, { gain: 0.1, delay: 0.06 });
        break;
      case 'key':
        this.tone(880, 0.14, { type: 'triangle', gain: 0.14 });
        this.tone(1174, 0.2, { type: 'triangle', gain: 0.12, delay: 0.08 });
        break;
      case 'locked': this.tone(140, 0.16, { type: 'square', gain: 0.09, slideTo: 90 }); break;
      case 'door':
        [523, 659, 784].forEach((f, i) => this.tone(f, 0.22, { type: 'triangle', gain: 0.13, delay: i * 0.07 }));
        break;
      case 'thorn': this.tone(110, 0.3, { type: 'sawtooth', gain: 0.14, slideTo: 55 }); break;
      case 'compass': this.tone(740, 0.35, { gain: 0.1, slideTo: 1480 }); break;
      case 'clear':
      case 'win':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.34, { type: 'triangle', gain: 0.15, delay: i * 0.1 }));
        break;
      case 'over':
        [392, 330, 262].forEach((f, i) => this.tone(f, 0.4, { type: 'triangle', gain: 0.13, delay: i * 0.16 }));
        break;
      case 'start': this.tone(659, 0.16, { type: 'triangle', gain: 0.1 }); break;
      default: break;
    }
  }
}
