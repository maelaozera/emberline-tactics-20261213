// Procedural WebAudio sound: short oscillator blips, no audio files. The context is
// created on the first user gesture; every cue is a tiny envelope over one or two tones.

let ctx = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type, gain, slideTo, delay) {
  const ac = ensureContext();
  if (!ac || muted) return;
  const t0 = ac.currentTime + (delay || 0);
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain || 0.12, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.08); },
  move() { tone(300, 0.09, 'sine', 0.05, 420); },
  swing() { tone(900, 0.12, 'sawtooth', 0.05, 240); },
  hit() { tone(160, 0.16, 'square', 0.1, 70); },
  crit() { tone(1200, 0.2, 'sawtooth', 0.1, 300); tone(180, 0.22, 'square', 0.12, 60, 0.03); },
  miss() { tone(520, 0.14, 'sine', 0.06, 780); },
  heal() { tone(523, 0.16, 'sine', 0.09); tone(784, 0.22, 'sine', 0.09, null, 0.1); },
  nova() { tone(110, 0.45, 'sawtooth', 0.14, 40); tone(880, 0.3, 'triangle', 0.08, 220, 0.02); },
  death() { tone(220, 0.4, 'triangle', 0.11, 55); },
  turn() { tone(440, 0.1, 'triangle', 0.07); tone(587, 0.12, 'triangle', 0.07, null, 0.09); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.32, 'triangle', 0.11, null, i * 0.14)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.36, 'triangle', 0.11, null, i * 0.16)); },
};
