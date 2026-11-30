// Emberfall Wilds — all sound is synthesized with WebAudio. No audio files,
// no network: short oscillator and noise bursts for chops, pickups, bites.
let ctx = null;
let muted = false;
let fireNoise = null;

export function ensureAudio() {
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      ctx = null;
    }
  }
  if (ctx && ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function toggleMute() {
  muted = !muted;
  if (muted) stopFireCrackle();
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(freq, dur, type, vol, slideTo) {
  if (muted) return;
  const ac = ensureAudio();
  if (!ac) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
  gain.gain.setValueAtTime(vol, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + dur);
}

function noiseBurst(dur, vol, lowpass) {
  if (muted) return;
  const ac = ensureAudio();
  if (!ac) return;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const gain = ac.createGain();
  gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start();
}

export const sfx = {
  chop() { noiseBurst(0.09, 0.5, 900); tone(140, 0.08, 'square', 0.12, 70); },
  rockHit() { noiseBurst(0.07, 0.45, 2400); tone(220, 0.06, 'square', 0.08, 160); },
  pickup() { tone(660, 0.09, 'sine', 0.18, 990); },
  eat() { tone(420, 0.1, 'sine', 0.16, 300); tone(520, 0.08, 'sine', 0.12, 380); },
  craft() { tone(330, 0.12, 'triangle', 0.2, 440); tone(494, 0.14, 'triangle', 0.2, 660); },
  build() { noiseBurst(0.15, 0.5, 700); tone(180, 0.15, 'triangle', 0.2, 120); },
  hurt() { tone(180, 0.25, 'sawtooth', 0.25, 60); },
  wolfDie() { tone(320, 0.4, 'sawtooth', 0.2, 50); },
  growl() { tone(90, 0.6, 'sawtooth', 0.14, 55); tone(70, 0.7, 'square', 0.08, 45); },
  dawn() { tone(392, 0.3, 'sine', 0.14); tone(523, 0.4, 'sine', 0.14); tone(659, 0.5, 'sine', 0.12); },
  dusk() { tone(330, 0.4, 'sine', 0.14, 220); tone(220, 0.5, 'sine', 0.12, 147); },
  click() { tone(800, 0.05, 'sine', 0.1); },
};

export function startFireCrackle() {
  if (muted || fireNoise) return;
  const ac = ensureAudio();
  if (!ac) return;
  const len = ac.sampleRate * 2;
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.12;
  const src = ac.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 500;
  const gain = ac.createGain();
  gain.gain.value = 0.25;
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start();
  fireNoise = { src, gain };
}

export function stopFireCrackle() {
  if (!fireNoise) return;
  try { fireNoise.src.stop(); } catch { /* already stopped */ }
  fireNoise = null;
}
