// Sound, all synthesised with WebAudio — no audio files, no network.
// Engine hum follows speed, skids hiss while drifting, and the countdown,
// lap and finish moments get short beeps and a little fanfare.

export function createAudio() {
  const state = { ctx: null, engine: null, engineGain: null, skid: null, skidGain: null, muted: false };
  return state;
}

function ensure(state) {
  if (state.ctx) return state.ctx;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  const ctx = new Ctx();
  state.ctx = ctx;
  // Engine: two detuned sawtooth oscillators through a low-pass filter.
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  osc1.type = 'sawtooth'; osc2.type = 'sawtooth';
  osc2.detune.value = 9;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 900;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  osc1.connect(filter); osc2.connect(filter);
  filter.connect(gain); gain.connect(ctx.destination);
  osc1.start(); osc2.start();
  state.engine = [osc1, osc2];
  state.engineGain = gain;
  // Skid: looped white noise through a band-pass filter.
  const len = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer; noise.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass'; band.frequency.value = 1400; band.Q.value = 0.8;
  const skidGain = ctx.createGain();
  skidGain.gain.value = 0;
  noise.connect(band); band.connect(skidGain); skidGain.connect(ctx.destination);
  noise.start();
  state.skidGain = skidGain;
  return ctx;
}

export function unlockAudio(state) {
  const ctx = ensure(state);
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

// Call every frame while racing: engine pitch follows speed, skid follows drift.
export function updateEngine(state, speed, topSpeed, drifting, racing) {
  if (!state.ctx || state.muted) return;
  const ctx = state.ctx;
  const ratio = Math.min(1, speed / topSpeed);
  const freq = 55 + ratio * 165;
  state.engine[0].frequency.setTargetAtTime(freq, ctx.currentTime, 0.06);
  state.engine[1].frequency.setTargetAtTime(freq * 1.5, ctx.currentTime, 0.06);
  state.engineGain.gain.setTargetAtTime(racing ? 0.035 + ratio * 0.05 : 0, ctx.currentTime, 0.08);
  state.skidGain.gain.setTargetAtTime(drifting && racing ? 0.05 : 0, ctx.currentTime, 0.05);
}

function beep(state, freq, dur, when, type = 'sine', vol = 0.16) {
  const ctx = ensure(state);
  if (!ctx || state.muted) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type; osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(vol, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain); gain.connect(ctx.destination);
  osc.start(t); osc.stop(t + dur + 0.05);
}

export function countdownBeep(state, final) {
  beep(state, final ? 880 : 440, final ? 0.5 : 0.16, 0, final ? 'triangle' : 'square', 0.14);
}

export function lapBeep(state) {
  beep(state, 660, 0.12, 0);
  beep(state, 880, 0.18, 0.12);
}

export function finishFanfare(state) {
  [523, 659, 784, 1047].forEach((f, i) => beep(state, f, 0.28, i * 0.13, 'triangle', 0.16));
}

export function scrapeSound(state) {
  beep(state, 180, 0.15, 0, 'sawtooth', 0.08);
}
