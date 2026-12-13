// WebAudio synth only — no files, no network. Starts muted until the first
// input (autoplay policy), M toggles mute, every cue pitch-wobbles slightly.
let ctx = null;
let muted = false;
let wobbleSeed = 3;

export function setMuted(value) { muted = !!value; return muted; }
export function isMuted() { return muted; }

function ensureContext() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

function tone(freq, dur, type, gain, slideTo) {
  const ac = ensureContext();
  if (!ac || muted) return;
  wobbleSeed = (wobbleSeed * 16807) % 2147483647;
  const wobble = 0.95 + (wobbleSeed / 2147483647) * 0.1;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  const now = ac.currentTime;
  osc.type = type || "sine";
  osc.frequency.setValueAtTime(freq * wobble, now);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo * wobble, now + dur);
  amp.gain.setValueAtTime(gain || 0.08, now);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

export function playSound(name) {
  if (muted) return;
  switch (name) {
    case "step": tone(220, 0.05, "triangle", 0.015); break;
    case "bump": tone(110, 0.09, "square", 0.03, 80); break;
    case "key": tone(880, 0.12, "sine", 0.07); setTimeout(() => tone(1320, 0.16, "sine", 0.07), 70); break;
    case "door": tone(330, 0.2, "triangle", 0.08, 520); break;
    case "relic": [660, 880, 1100].forEach((f, i) => setTimeout(() => tone(f, 0.16, "sine", 0.07), i * 80)); break;
    case "shrine": tone(520, 0.3, "sine", 0.06, 780); break;
    case "flare": tone(1200, 0.25, "sawtooth", 0.04, 300); break;
    case "dash": tone(400, 0.14, "triangle", 0.05, 900); break;
    case "shears": tone(1600, 0.06, "square", 0.03, 900); break;
    case "chalk": tone(700, 0.08, "triangle", 0.03, 500); break;
    case "compass": tone(990, 0.14, "sine", 0.05); break;
    case "oil": tone(440, 0.18, "sine", 0.05, 660); break;
    case "wrong": tone(240, 0.14, "square", 0.04, 170); break;
    case "caught": tone(392, 0.35, "sawtooth", 0.07, 98); break;
    case "boss": tone(98, 0.5, "sawtooth", 0.09, 65); break;
    case "clear": [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.22, "triangle", 0.08), i * 110)); break;
    case "lose": [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.3, "triangle", 0.07), i * 160)); break;
    default: tone(520, 0.07, "sine", 0.03);
  }
}

export function unlockAudio() { ensureContext(); }
