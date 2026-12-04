// Sound, synthesized in code with WebAudio — no audio files to ship.
// A soft blip for scans, a chime for discoveries, a low hum while the
// engine burns. M toggles it; it starts only after the first key press,
// so browsers allow it.

export function createAudio() {
  return { ctx: null, muted: false, hum: null };
}

function ensure(audio) {
  if (audio.ctx) return audio.ctx;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audio.ctx = new Ctx();
  } catch {
    return null;
  }
  return audio.ctx;
}

function blip(audio, freq, seconds, type = 'sine', gain = 0.08) {
  if (audio.muted) return;
  const ctx = ensure(audio);
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  amp.gain.setValueAtTime(gain, now);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + seconds);
}

export function playScan(audio) {
  blip(audio, 880, 0.12, 'sine', 0.05);
}

export function playDiscover(audio) {
  blip(audio, 523, 0.18, 'sine', 0.09);
  setTimeout(() => blip(audio, 784, 0.28, 'sine', 0.09), 90);
  setTimeout(() => blip(audio, 1047, 0.35, 'sine', 0.07), 190);
}

export function playDock(audio) {
  blip(audio, 392, 0.15, 'triangle', 0.07);
  setTimeout(() => blip(audio, 523, 0.2, 'triangle', 0.07), 120);
}

export function playWarn(audio) {
  blip(audio, 220, 0.25, 'square', 0.04);
}

// A quiet engine hum while thrusting: one oscillator, gain follows thrust.
export function setHum(audio, on) {
  if (audio.muted) on = false;
  const ctx = ensure(audio);
  if (!ctx) return;
  if (on && !audio.hum) {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(55, ctx.currentTime);
    amp.gain.setValueAtTime(0.0, ctx.currentTime);
    amp.gain.linearRampToValueAtTime(0.025, ctx.currentTime + 0.1);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start();
    audio.hum = { osc, amp };
  } else if (!on && audio.hum) {
    const { osc, amp } = audio.hum;
    amp.gain.linearRampToValueAtTime(0.0, ctx.currentTime + 0.08);
    osc.stop(ctx.currentTime + 0.12);
    audio.hum = null;
  }
}
