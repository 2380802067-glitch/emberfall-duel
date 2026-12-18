// Synthesized WebAudio sound effects — no audio files, everything is oscillators and
// filtered noise, so the game plays offline. Muted until the first user gesture.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, gain = 0.1, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 900;
  const amp = ctx.createGain(); amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ctx.destination);
  src.start(t0);
}

const SFX = {
  click: () => tone(660, 0.06, 'triangle', 0.06),
  draw: () => noiseBurst(0.08, 0.04),
  play: () => { tone(392, 0.12, 'triangle', 0.1, 587); noiseBurst(0.06, 0.05); },
  attack: () => { noiseBurst(0.12, 0.12); tone(180, 0.14, 'sawtooth', 0.05, 90); },
  hit: () => { tone(140, 0.16, 'square', 0.08, 70); noiseBurst(0.1, 0.09); },
  shield: () => tone(880, 0.18, 'sine', 0.07, 1174),
  heal: () => { tone(523, 0.16, 'sine', 0.07); tone(784, 0.22, 'sine', 0.07, null, 0.09); },
  turn: () => tone(440, 0.1, 'triangle', 0.05, 554),
  error: () => tone(196, 0.14, 'square', 0.05, 147),
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, 'triangle', 0.1, null, i * 0.13)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.09, null, i * 0.16)),
};

export function playSfx(name) {
  if (SFX[name]) SFX[name]();
}
