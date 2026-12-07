// Propwash audio: everything is synthesized with WebAudio (no files).
let ctx = null, master = null, engine = null, muted = false, noiseBuf = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.55; master.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

export function setMuted(m) { muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : 0.55, ctx.currentTime, 0.05); }
export const isMuted = () => muted;

function tone(freq, dur, { type = 'sine', vol = 0.2, slide = 0, delay = 0, attack = 0.005 } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}

function noise(dur, { vol = 0.3, f0 = 1200, f1 = 300, q = 0.8, delay = 0, type = 'lowpass' } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.05);
}

let cogPitch = 0, cogT = 0;
export const sfx = {
  cog() {
    const now = performance.now();
    cogPitch = now - cogT < 350 ? Math.min(cogPitch + 1, 12) : 0; cogT = now;
    const f = 880 * Math.pow(2, cogPitch / 24);
    tone(f, 0.09, { type: 'triangle', vol: 0.12 }); tone(f * 1.5, 0.08, { type: 'sine', vol: 0.06, delay: 0.03 });
  },
  gateGood() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.12, delay: i * 0.05 })); noise(0.35, { vol: 0.12, f0: 3000, f1: 800, type: 'bandpass' }); },
  gateBad() { tone(330, 0.3, { type: 'sawtooth', vol: 0.08, slide: 0.5 }); tone(247, 0.35, { type: 'square', vol: 0.05, slide: 0.5, delay: 0.06 }); },
  crash() { noise(0.5, { vol: 0.5, f0: 2000, f1: 120 }); tone(90, 0.3, { type: 'sine', vol: 0.3, slide: 0.5 }); },
  upgrade() { [392, 523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.35, { type: 'triangle', vol: 0.11, delay: i * 0.06 })); noise(0.8, { vol: 0.08, f0: 6000, f1: 1500, type: 'highpass' }); },
  downgrade() { [523, 440, 349].forEach((f, i) => tone(f, 0.25, { type: 'triangle', vol: 0.1, delay: i * 0.08 })); },
  launch() { noise(1.2, { vol: 0.35, f0: 300, f1: 4000, type: 'bandpass', q: 1.5 }); tone(150, 0.9, { type: 'sawtooth', vol: 0.06, slide: 3 }); },
  ring() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.25, { type: 'sine', vol: 0.12, delay: i * 0.04 })); noise(0.4, { vol: 0.15, f0: 1500, f1: 6000, type: 'bandpass' }); },
  splash() { noise(1.2, { vol: 0.45, f0: 3000, f1: 200 }); noise(0.4, { vol: 0.25, f0: 600, f1: 100, delay: 0.05 }); },
  click() { tone(660, 0.06, { type: 'triangle', vol: 0.1 }); },
  buy() { tone(784, 0.1, { type: 'triangle', vol: 0.12 }); tone(1175, 0.18, { type: 'triangle', vol: 0.12, delay: 0.07 }); },
  tick() { tone(1400, 0.03, { type: 'square', vol: 0.03 }); },
  goal() { [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(f, 0.3, { type: 'triangle', vol: 0.13, delay: i * 0.09 })); },
};

// continuous engine drone
export function engineStart() {
  if (!ctx || engine) return;
  const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), lfo = ctx.createOscillator();
  const lg = ctx.createGain(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  o1.type = 'sawtooth'; o2.type = 'square'; lfo.type = 'sine';
  o1.frequency.value = 70; o2.frequency.value = 35.5; lfo.frequency.value = 18; lg.gain.value = 0.35;
  f.type = 'lowpass'; f.frequency.value = 600; f.Q.value = 2;
  g.gain.value = 0;
  lfo.connect(lg); lg.connect(g.gain);
  o1.connect(f); o2.connect(f); f.connect(g); g.connect(master);
  o1.start(); o2.start(); lfo.start();
  const wind = ctx.createBufferSource(); wind.buffer = noiseBuf; wind.loop = true;
  const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 800; wf.Q.value = 0.6;
  const wg = ctx.createGain(); wg.gain.value = 0;
  wind.connect(wf); wf.connect(wg); wg.connect(master); wind.start();
  engine = { o1, o2, lfo, f, g, wg, wf, wind };
}
export function engineSet(level, pitch, windAmt = 0, jet = false) {
  if (!engine) return;
  const t = ctx.currentTime;
  engine.g.gain.setTargetAtTime(level * 0.07, t, 0.1);
  engine.o1.frequency.setTargetAtTime(pitch, t, 0.15);
  engine.o2.frequency.setTargetAtTime(pitch * 0.507, t, 0.15);
  engine.lfo.frequency.setTargetAtTime(jet ? 60 : pitch / 4, t, 0.2);
  engine.f.frequency.setTargetAtTime(jet ? 2400 : 500 + pitch * 3, t, 0.2);
  engine.wg.gain.setTargetAtTime(windAmt * 0.12, t, 0.2);
  engine.wf.frequency.setTargetAtTime(500 + windAmt * 900, t, 0.2);
}
export function engineStop() {
  if (!engine) return;
  const e = engine; engine = null;
  e.g.gain.setTargetAtTime(0, ctx.currentTime, 0.1); e.wg.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
  setTimeout(() => { try { e.o1.stop(); e.o2.stop(); e.lfo.stop(); e.wind.stop(); } catch (_) {} }, 600);
}
