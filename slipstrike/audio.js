// Synthesized sound: layered gunshots, mechanical reload foley, footsteps, UI cues.
// Almost every sound is generated at runtime. The only sample is sfx/headshot.mp3, supplied by the game's owner.
let headBuf = null;
let ac = null, master, verbIn, noise, listenerOK = false;

function impulse(sec, decay) {
  const len = ac.sampleRate * sec, b = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay) * (i < ac.sampleRate * 0.012 ? 0.3 : 1); }
  return b;
}
export function initAudio() {
  if (ac) { ac.resume(); return; }
  ac = new AudioContext();
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -16; comp.knee.value = 8; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.18;
  master = ac.createGain(); master.gain.value = 0.7;
  master.connect(comp).connect(ac.destination);
  const verb = ac.createConvolver(); verb.buffer = impulse(1.6, 3.2);
  verbIn = ac.createGain(); verbIn.gain.value = 0.22;
  verbIn.connect(verb).connect(master);
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  listenerOK = !!ac.listener.positionX;
  fetch('sfx/headshot.mp3').then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(d => ac.decodeAudioData(d)).then(b => { headBuf = b; }).catch(() => {});
}
export const setVolume = v => { if (master) master.gain.value = v; };
export function setReverb(amount) { if (verbIn) verbIn.gain.value = amount; }

export function setListener(p, fwd) {
  if (!ac) return;
  const L = ac.listener, t = ac.currentTime;
  if (listenerOK) {
    L.positionX.setValueAtTime(p.x, t); L.positionY.setValueAtTime(p.y, t); L.positionZ.setValueAtTime(p.z, t);
    L.forwardX.setValueAtTime(fwd.x, t); L.forwardY.setValueAtTime(fwd.y, t); L.forwardZ.setValueAtTime(fwd.z, t);
    L.upX.setValueAtTime(0, t); L.upY.setValueAtTime(1, t); L.upZ.setValueAtTime(0, t);
  } else { L.setPosition(p.x, p.y, p.z); L.setOrientation(fwd.x, fwd.y, fwd.z, 0, 1, 0); }
}

// output bus: direct (own sounds) or positional with distance muffling
function bus(pos, dist = 0, wet = 1) {
  const g = ac.createGain();
  if (!pos) { g.connect(master); const s = ac.createGain(); s.gain.value = 0.5 * wet; g.connect(s).connect(verbIn); return g; }
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.max(900, 16000 / (1 + dist * 0.09));
  const pan = ac.createPanner();
  pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = 4; pan.rolloffFactor = 1.1; pan.maxDistance = 200;
  if (pan.positionX) { pan.positionX.value = pos.x; pan.positionY.value = pos.y; pan.positionZ.value = pos.z; } else pan.setPosition(pos.x, pos.y, pos.z);
  g.connect(lp).connect(pan).connect(master);
  const s = ac.createGain(); s.gain.value = Math.min(1.2, 0.4 + dist * 0.02) * wet; lp.connect(s).connect(verbIn); // far shots are more reverb
  return g;
}
function nz(out, t, dur, type, freq, q, gain, attack = 0.001, rate = 1) {
  const src = ac.createBufferSource(); src.buffer = noise; src.playbackRate.value = rate;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out); src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  return f;
}
function osc(out, t, dur, type, f0, f1, gain, attack = 0.001) {
  const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + dur);
  const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
}

/* Gunshot profile (per weapon, in weapons.js):
   crack: [hp freq, gain, dur]   supersonic snap / transient
   body:  [bp freq, Q, gain, dur] main report
   boom:  [f0, f1, gain, dur]    low-end punch
   mech:  [freq, gain]           action noise (bolt/slide)
   wet:   outdoor tail amount
   Each profile is rendered once into a few short stereo buffers (sample by sample, with saturation,
   a sub thump, metallic action ring and slapback echoes), then played back with small pitch jitter. */
class Filt {
  constructor(type, f, q, sr) { this.type = type; this.q = q; this.sr = sr; this.x1 = this.x2 = this.y1 = this.y2 = 0; this.set(f); }
  set(f) {
    const w = 2 * Math.PI * Math.min(f, this.sr * 0.45) / this.sr, cs = Math.cos(w), al = Math.sin(w) / (2 * this.q);
    let b0, b1, b2;
    if (this.type === 'lp') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; }
    else if (this.type === 'hp') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; }
    else { b0 = al; b1 = 0; b2 = -al; }
    const a0 = 1 + al;
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = -2 * cs / a0; this.a2 = (1 - al) / a0;
  }
  run(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y;
  }
}
function renderShot(p, own) {
  const sr = ac.sampleRate, wet = p.wet ?? 1;
  const dur = 0.32 + wet * 0.28, len = Math.ceil(sr * dur);
  const L = new Float32Array(len), Rt = new Float32Array(len), dry = new Float32Array(len);
  const v = 0.94 + Math.random() * 0.12;
  const [cF, cG, cD] = p.crack, [bF, bQ, bG, bD] = p.body, [f0, f1, mG, mD] = p.boom;
  const hpC = new Filt('hp', cF * v, 0.7, sr), bp = new Filt('bp', bF * v, bQ, sr), lpB = new Filt('lp', 1900 * v, 0.6, sr), bp2 = new Filt('bp', bF * 2.3 * v, 1.4, sr);
  const drive = 2.2 + bG * 1.2, dn = Math.tanh(drive);
  let ph = 0, ph2 = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    if ((i & 31) === 0) { const k = Math.min(1, t / bD); bp.set(bF * v * (1 - 0.55 * k)); bp2.set(bF * 2.3 * v * (1 - 0.4 * k)); }
    const n = Math.random() * 2 - 1;
    // transient + supersonic crack
    let x = n * Math.exp(-t / 0.0012) * 1.1 + (i < 3 ? 0.9 : 0);
    x += hpC.run(n) * cG * 1.6 * Math.exp(-t / (cD * 0.3));
    // main report: two resonant bands sweeping down + a broad low body
    const benv = (1 - Math.exp(-t / 0.0008)) * Math.exp(-t / (bD * 0.38));
    x += (bp.run(n) * 2.6 + bp2.run(n) * 1.2) * bG * benv;
    x += lpB.run(n) * bG * 0.9 * Math.exp(-t / (bD * 0.65));
    // sub thump: pitch-dropping sine with a little 2nd harmonic
    const kf = Math.min(1, t / mD), f = f0 * v * Math.pow(f1 / f0, kf);
    ph += 2 * Math.PI * f / sr; ph2 += 4 * Math.PI * f / sr;
    const menv = (1 - Math.exp(-t / 0.0015)) * Math.exp(-t / (mD * 0.42));
    x += (Math.sin(ph) + 0.3 * Math.sin(ph2)) * mG * 1.3 * menv;
    dry[i] = Math.tanh(x * drive) / dn;
  }
  // action clank (own gun only): inharmonic metal partials ~35 ms after the shot
  if (own && p.mech) {
    const [mf, mg] = p.mech, s0 = Math.floor(0.03 * sr), parts = [1, 1.53, 2.29, 3.11];
    for (let i = s0; i < Math.min(len, s0 + sr * 0.09); i++) {
      const t = (i - s0) / sr; let m = (Math.random() * 2 - 1) * Math.exp(-t / 0.002) * 0.5;
      parts.forEach((k, j) => { m += Math.sin(2 * Math.PI * mf * k * t + j) * Math.exp(-t / (0.022 / (1 + j * 0.4))) / (1 + j); });
      dry[i] += m * mg * 2.2;
    }
  }
  // outdoor tail: decorrelated noise wash per channel + slapback echoes off nearby walls
  const tlL = new Filt('lp', 1100, 0.5, sr), tlR = new Filt('lp', 1000, 0.5, sr), echoLp = new Filt('lp', 1600, 0.5, sr);
  const tailG = 0.16 * wet * (0.6 + bG * 0.5), tailT = 0.09 + wet * 0.1;
  const d1 = Math.floor(sr * (0.075 + Math.random() * 0.03)), d2 = Math.floor(sr * (0.15 + Math.random() * 0.05));
  for (let i = 0; i < len; i++) {
    const t = i / sr, te = (1 - Math.exp(-t / 0.012)) * Math.exp(-t / tailT) * tailG;
    const e = echoLp.run((i >= d1 ? dry[i - d1] * 0.26 : 0) + (i >= d2 ? dry[i - d2] * 0.12 : 0)) * wet;
    L[i] = dry[i] + tlL.run(Math.random() * 2 - 1) * te + e;
    Rt[i] = dry[i] + tlR.run(Math.random() * 2 - 1) * te + e * (own ? 0.8 : 1);
  }
  // fade out + normalise
  let peak = 0;
  const fade = Math.floor(sr * 0.04);
  for (let i = 0; i < len; i++) {
    if (i > len - fade) { const k = (len - i) / fade; L[i] *= k; Rt[i] *= k; }
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(Rt[i]));
  }
  const buf = ac.createBuffer(2, len, sr), s = 0.92 / (peak || 1);
  const a = buf.getChannelData(0), b = buf.getChannelData(1);
  for (let i = 0; i < len; i++) { a[i] = L[i] * s; b[i] = Rt[i] * s; }
  return buf;
}
const shotCache = new Map();
function shotBuffers(p, own) {
  let c = shotCache.get(p);
  if (!c) { c = { own: [], world: [] }; shotCache.set(p, c); }
  const arr = own ? c.own : c.world;
  if (arr.length < 3) arr.push(renderShot(p, own));
  return arr[(Math.random() * arr.length) | 0];
}
export function warmGunshots(profiles) { if (ac) for (const p of profiles) for (let i = 0; i < 3; i++) { shotBuffers(p, true); shotBuffers(p, false); } }
export function gunshot(p, pos = null, dist = 0, vol = 1) {
  if (!ac) return;
  const t = ac.currentTime + (pos ? Math.min(dist / 340, 0.25) : 0); // sound travel delay
  const out = bus(pos, dist, (p.wet ?? 1) * 0.6); out.gain.value = vol * (pos ? 1.5 : 0.85);
  const src = ac.createBufferSource(); src.buffer = shotBuffers(p, !pos);
  src.playbackRate.value = 0.96 + Math.random() * 0.08;
  src.connect(out); src.start(t);
}

// mechanical foley
function metal(out, t, f, gain, dur = 0.05) {
  nz(out, t, dur, 'bandpass', f, 5, gain);
  osc(out, t, dur * 1.6, 'sine', f * 1.47, f * 1.4, gain * 0.25);
  osc(out, t, dur * 1.2, 'square', f * 0.5, f * 0.48, gain * 0.05);
}
function thunk(out, t, f, gain, dur = 0.08) { nz(out, t, dur, 'lowpass', f, 1, gain); osc(out, t, dur, 'sine', f * 0.4, f * 0.2, gain * 0.6); }
const FOLEY = {
  magOut: (o, t) => { metal(o, t, 1700, 0.25); thunk(o, t + 0.02, 500, 0.2); },
  magIn: (o, t) => { thunk(o, t, 380, 0.3); metal(o, t + 0.01, 2300, 0.35, 0.04); metal(o, t + 0.07, 3100, 0.2, 0.03); },
  rack: (o, t) => { metal(o, t, 1500, 0.3, 0.05); nz(o, t + 0.03, 0.07, 'bandpass', 2600, 3, 0.12); metal(o, t + 0.12, 2600, 0.35, 0.05); },
  boltUp: (o, t) => { metal(o, t, 2200, 0.25, 0.04); nz(o, t + 0.04, 0.12, 'bandpass', 3000, 2, 0.1); },
  boltDown: (o, t) => { nz(o, t, 0.1, 'bandpass', 2600, 2, 0.1); metal(o, t + 0.1, 1800, 0.35, 0.05); },
  pump: (o, t) => { nz(o, t, 0.09, 'bandpass', 900, 2, 0.25); metal(o, t + 0.07, 1300, 0.3); nz(o, t + 0.16, 0.08, 'bandpass', 1300, 2, 0.25); metal(o, t + 0.22, 1900, 0.35); },
  shell: (o, t) => { metal(o, t, 2800, 0.2, 0.03); thunk(o, t + 0.04, 600, 0.15, 0.05); },
  cylOpen: (o, t) => { metal(o, t, 2500, 0.3, 0.04); for (let i = 0; i < 4; i++) metal(o, t + 0.05 + i * 0.03, 4200, 0.08, 0.02); },
  casings: (o, t) => { for (let i = 0; i < 6; i++) metal(o, t + i * 0.025 + Math.random() * 0.02, 4500 + Math.random() * 1500, 0.08, 0.06); },
  cylClose: (o, t) => { metal(o, t, 2000, 0.4, 0.05); },
  click: (o, t) => { metal(o, t, 3200, 0.25, 0.02); },
  draw: (o, t) => { nz(o, t, 0.15, 'bandpass', 1200, 1, 0.08, 0.03); metal(o, t + 0.12, 2400, 0.18, 0.04); },
  cyl: (o, t) => { metal(o, t, 3600, 0.12, 0.02); },
};
export function foley(name, pos = null, dist = 0, vol = 1) {
  if (!ac || !FOLEY[name]) return;
  const o = bus(pos, dist, 0.3); o.gain.value = vol;
  FOLEY[name](o, ac.currentTime);
}

// footsteps by surface
const SURF = { tile: [900, 1.2, 0.18], sand: [500, 0.7, 0.22], snow: [1600, 0.9, 0.16], metal: [1300, 3, 0.2], wood: [700, 1.5, 0.2] };
export function footstep(surface, pos = null, dist = 0, vol = 1) {
  if (!ac) return;
  const [f, q, g] = SURF[surface] || SURF.tile, o = bus(pos, dist, 0.15), t = ac.currentTime, v = 0.85 + Math.random() * 0.3;
  o.gain.value = vol;
  nz(o, t, 0.07, 'bandpass', f * v, q, g, 0.004);
  osc(o, t, 0.06, 'sine', 120 * v, 60, g * 0.7, 0.003);
  if (surface === 'snow') for (let i = 0; i < 4; i++) nz(o, t + i * 0.012, 0.02, 'highpass', 3000, 1, g * 0.4);
  if (surface === 'metal') metal(o, t, 1800 * v, g * 0.25, 0.08);
}
export function land(surface, hard) { if (!ac) return; footstep(surface, null, 0, 1.4); const o = bus(null, 0, 0.2); osc(o, ac.currentTime, 0.14, 'sine', 110, 45, hard ? 0.45 : 0.25); }
export function jump() { if (!ac) return; const o = bus(null, 0, 0.1); nz(o, ac.currentTime, 0.12, 'bandpass', 700, 0.8, 0.06, 0.03); }
let slideSrc = null;
export function slide(on, surface) {
  if (!ac) return;
  if (on && !slideSrc) {
    const src = ac.createBufferSource(); src.buffer = noise; src.loop = true;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = surface === 'snow' ? 2200 : surface === 'sand' ? 900 : 1400; f.Q.value = 0.8;
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.16, ac.currentTime + 0.05);
    src.connect(f).connect(g).connect(master); src.start(); slideSrc = { src, g };
  } else if (!on && slideSrc) {
    const { src, g } = slideSrc; const t = ac.currentTime;
    g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15); src.stop(t + 0.2); slideSrc = null;
  }
}
export function hit(head) {
  if (!ac) return; const o = bus(null, 0, 0), t = ac.currentTime;
  if (head) { osc(o, t, 0.16, 'triangle', 1900, 1850, 0.22); osc(o, t, 0.12, 'sine', 2850, 2800, 0.12); }
  else { osc(o, t, 0.05, 'square', 1250, 1150, 0.07); nz(o, t, 0.03, 'highpass', 4000, 1, 0.08); }
}
export function killConfirm(head) {
  if (!ac) return; const o = bus(null, 0, 0.3), t = ac.currentTime;
  osc(o, t, 0.12, 'triangle', 880, 880, 0.2); osc(o, t + 0.08, 0.28, 'triangle', head ? 1760 : 1320, head ? 1760 : 1320, 0.22);
}
export function hurt() { if (!ac) return; const o = bus(null, 0, 0.1), t = ac.currentTime; osc(o, t, 0.16, 'sine', 140, 60, 0.4); nz(o, t, 0.1, 'lowpass', 600, 1, 0.25); }
export function bulletWhiz(pos) { if (!ac) return; const o = bus(pos, 2, 0), t = ac.currentTime; const f = nz(o, t, 0.12, 'bandpass', 3500, 6, 0.18, 0.04); f.frequency.exponentialRampToValueAtTime(1500, t + 0.12); }
export function impact(pos, dist, soft) { if (!ac || dist > 40) return; const o = bus(pos, dist, 0.2), t = ac.currentTime; nz(o, t, 0.05, soft ? 'lowpass' : 'bandpass', soft ? 700 : 2500, 2, 0.12); }
export function ui(kind = 'click') {
  if (!ac) return; const o = bus(null, 0, 0), t = ac.currentTime;
  if (kind === 'start') { osc(o, t, 0.15, 'triangle', 520, 520, 0.18); osc(o, t + 0.12, 0.3, 'triangle', 780, 780, 0.18); }
  else if (kind === 'win') [523, 659, 784, 1047].forEach((f, i) => osc(o, t + i * 0.12, 0.35, 'triangle', f, f, 0.18));
  else if (kind === 'lose') [392, 330, 262].forEach((f, i) => osc(o, t + i * 0.15, 0.35, 'triangle', f, f, 0.16));
  else osc(o, t, 0.04, 'square', 900, 800, 0.05);
}

// crunchy headshot: bone crack clicks through a hard clipper, a wet body and a low thud
let crushCurve = null;
export function headCrunch(pos = null, dist = 0, vol = 1) {
  if (!ac) return;
  const o = bus(pos, dist, 0.15), t = ac.currentTime; o.gain.value = vol;
  if (headBuf) { o.gain.value = vol * 0.9; const s = ac.createBufferSource(); s.buffer = headBuf; s.connect(o); s.start(t); return; }
  if (!crushCurve) { crushCurve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; crushCurve[i] = Math.tanh(x * 9) * 0.8; } }
  const ws = ac.createWaveShaper(); ws.curve = crushCurve; ws.oversample = '2x'; ws.connect(o);
  for (let i = 0; i < 6; i++) nz(ws, t + i * 0.006 + Math.random() * 0.004, 0.014 + Math.random() * 0.01, 'bandpass', 1400 + Math.random() * 3200, 1.6, 0.55);
  const body = nz(ws, t + 0.002, 0.11, 'bandpass', 900, 1.4, 0.45, 0.002); body.frequency.exponentialRampToValueAtTime(350, t + 0.11);
  osc(o, t, 0.13, 'sine', 170, 48, 0.7);
  osc(o, t + 0.012, 0.07, 'triangle', 2400, 2200, 0.1);
}
