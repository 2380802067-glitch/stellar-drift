// Tiny synthesised sound effects: no audio files, just the Web Audio oscillator, created
// lazily on the first user gesture (browsers block audio before one). Everything is
// guarded, so a browser without audio still plays silently.

let context = null;

function audio() {
  if (context) return context;
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    context = new Ctor();
    return context;
  } catch {
    return null;
  }
}

function tone(freq, seconds, type, gain, when = 0) {
  const ctx = audio();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') void ctx.resume();
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    const start = ctx.currentTime + when;
    amp.gain.setValueAtTime(gain, start);
    amp.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  } catch {
    // Sound is garnish: never let it break the game.
  }
}

export function playScan() {
  tone(880, 0.35, 'sine', 0.08);
  tone(1320, 0.25, 'sine', 0.05, 0.08);
}

export function playSurvey() {
  tone(523, 0.18, 'triangle', 0.09);
  tone(659, 0.18, 'triangle', 0.09, 0.1);
  tone(784, 0.3, 'triangle', 0.09, 0.2);
}

export function playHit() {
  tone(140, 0.25, 'sawtooth', 0.1);
}

export function playRefuel() {
  tone(392, 0.15, 'sine', 0.06);
  tone(494, 0.2, 'sine', 0.06, 0.12);
}

export function playEnd(won) {
  if (won) {
    tone(523, 0.2, 'triangle', 0.09);
    tone(659, 0.2, 'triangle', 0.09, 0.15);
    tone(784, 0.45, 'triangle', 0.09, 0.3);
  } else {
    tone(330, 0.3, 'sine', 0.08);
    tone(220, 0.5, 'sine', 0.08, 0.2);
  }
}
