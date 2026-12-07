// Weapon table + first-person viewmodels (original designs).
import * as THREE from 'three';

/* move: movement-speed multiplier. auto: hold to fire. sight: dot | iron | scope.
   snd: gunshot profile (see audio.js). reloadSeq: [fraction of reload time, foley]. bot: preferred range + aim tolerance */
export const WEAPONS = [
  { id: 'carbine', name: 'Pulse Carbine', cls: 'Rifle', dmg: 23, head: 1.6, rate: 0.1, auto: true, mag: 30, reload: 1.6, pellets: 1, hip: 0.02, ads: 0.003, adsFov: 55, kick: 0.012, kickYaw: 0.004, move: 1.0, range: 1, sight: 'iron',
    snd: { crack: [2400, 0.5, 0.03], body: [1100, 0.9, 0.9, 0.09], boom: [140, 45, 0.7, 0.13], mech: [2600, 0.08] },
    reloadSeq: [[0.15, 'magOut'], [0.6, 'magIn'], [0.85, 'rack']], pref: 15, tol: 0.06, color: 0x3fb8af },
  { id: 'hornet', name: 'Hornet', cls: 'SMG', dmg: 16, head: 1.45, rate: 0.065, auto: true, mag: 32, reload: 1.3, pellets: 1, hip: 0.03, ads: 0.012, adsFov: 62, kick: 0.009, kickYaw: 0.006, move: 1.08, range: 0.7, sight: 'iron',
    snd: { crack: [3000, 0.35, 0.02], body: [1500, 1.1, 0.7, 0.06], boom: [170, 60, 0.45, 0.09], mech: [3200, 0.06] },
    reloadSeq: [[0.15, 'magOut'], [0.55, 'magIn'], [0.82, 'rack']], pref: 9, tol: 0.1, color: 0xffd23f },
  { id: 'breacher', name: 'Breacher', cls: 'Shotgun', dmg: 13, head: 1.35, rate: 0.75, auto: false, mag: 6, reload: 1.9, pellets: 9, hip: 0.07, ads: 0.055, adsFov: 68, kick: 0.05, kickYaw: 0.01, move: 1.03, falloff: [9, 24], range: 0.4, sight: 'bead',
    snd: { crack: [1800, 0.6, 0.04], body: [700, 0.7, 1.1, 0.16], boom: [110, 35, 1.0, 0.22], mech: null, wet: 1.3 },
    reloadSeq: [[0.12, 'shell'], [0.3, 'shell'], [0.48, 'shell'], [0.66, 'shell'], [0.86, 'pump']], after: [0.28, 'pump'], pref: 6, tol: 0.14, color: 0xff8a5c },
  { id: 'longshot', name: 'Longshot', cls: 'Sniper', dmg: 95, head: 2.2, rate: 1.1, auto: false, mag: 4, reload: 2.3, pellets: 1, hip: 0.08, ads: 0, adsFov: 22, kick: 0.06, kickYaw: 0.01, move: 0.92, range: 1.6, sight: 'scope',
    snd: { crack: [3500, 0.9, 0.05], body: [900, 0.6, 1.2, 0.2], boom: [95, 30, 1.1, 0.3], mech: null, wet: 1.6 },
    reloadSeq: [[0.08, 'boltUp'], [0.3, 'magOut'], [0.62, 'magIn'], [0.88, 'boltDown']], after: [0.35, 'boltUp', 0.6, 'boltDown'], pref: 28, tol: 0.03, color: 0x9b7bff },
  { id: 'anvil', name: 'Anvil', cls: 'LMG', dmg: 25, head: 1.5, rate: 0.11, auto: true, mag: 60, reload: 3.1, pellets: 1, hip: 0.042, ads: 0.012, adsFov: 60, kick: 0.011, kickYaw: 0.007, move: 0.88, range: 1, sight: 'iron',
    snd: { crack: [2000, 0.55, 0.03], body: [850, 0.8, 1.0, 0.11], boom: [120, 40, 0.85, 0.16], mech: [2000, 0.08] },
    reloadSeq: [[0.1, 'boltUp'], [0.3, 'magOut'], [0.62, 'magIn'], [0.85, 'boltDown']], pref: 16, tol: 0.07, color: 0x8a9a5b },
  { id: 'ranger', name: 'Ranger', cls: 'Marksman', dmg: 40, head: 1.75, rate: 0.2, auto: false, mag: 12, reload: 1.7, pellets: 1, hip: 0.035, ads: 0.0015, adsFov: 45, kick: 0.028, kickYaw: 0.006, move: 0.97, range: 1.3, sight: 'iron',
    snd: { crack: [2800, 0.7, 0.04], body: [1000, 0.8, 1.0, 0.13], boom: [120, 38, 0.9, 0.18], mech: [2400, 0.08], wet: 1.2 },
    reloadSeq: [[0.15, 'magOut'], [0.58, 'magIn'], [0.84, 'rack']], pref: 20, tol: 0.045, color: 0x4d8fff },
];
export const SECONDARY = { id: 'bulldog', name: 'Bulldog', cls: 'Revolver', dmg: 45, head: 1.6, rate: 0.36, auto: false, mag: 6, reload: 1.8, pellets: 1, hip: 0.016, ads: 0.005, adsFov: 62, kick: 0.04, kickYaw: 0.008, move: 1.05, range: 0.9, sight: 'iron',
  snd: { crack: [2600, 0.75, 0.04], body: [950, 0.8, 1.1, 0.13], boom: [130, 40, 0.9, 0.18], mech: null, wet: 1.2 },
  reloadSeq: [[0.08, 'cylOpen'], [0.25, 'casings'], [0.55, 'shell'], [0.7, 'shell'], [0.88, 'cylClose']], pref: 12, tol: 0.05, color: 0xb0b8c8 };

export const STATS = w => ({
  Damage: Math.min(1, (w.dmg * w.pellets) / 110),
  'Fire rate': Math.min(1, 0.09 / w.rate * 0.9),
  Mobility: Math.min(1, (w.move - 0.8) / 0.3),
  Range: Math.min(1, w.range / 1.6),
});

// ---------------------------------------------------------------- viewmodels
const mats = new Map();
const M = (c, e) => { const k = c + '|' + (e || 0); if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ color: c, emissive: e || 0 })); return mats.get(k); };
const DARK = 0x262433, MID = 0x3d3a4f, METAL = 0x8c93a3, SLEEVE = 0x2f3a5c, GLOVE = 0x1f1f26, SKIN = 0xd9a07a;

function part(parent, w, h, d, c, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M(c)); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); parent.add(m); return m;
}
function cyl(parent, r, len, c, x, y, z, axis = 'z', seg = 12) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), M(c)); m.position.set(x, y, z);
  if (axis === 'z') m.rotation.x = Math.PI / 2; if (axis === 'x') m.rotation.z = Math.PI / 2;
  parent.add(m); return m;
}
// arm: hand at (x,y,z), forearm runs back/down toward the camera edge
let armsOn = true;
function arm(parent, x, y, z, side, sleeve) {
  const g = new THREE.Group(); g.position.set(x, y, z); if (!armsOn) return g; parent.add(g);
  part(g, 0.065, 0.075, 0.1, GLOVE, 0, 0, 0);
  part(g, 0.02, 0.03, 0.07, SKIN, side * -0.03, 0.035, -0.02); // thumb
  const fa = new THREE.Group(); fa.rotation.set(0.75, side * 0.3, 0); g.add(fa);
  part(fa, 0.085, 0.085, 0.42, sleeve, 0, -0.02, 0.24);
  part(fa, 0.09, 0.09, 0.06, 0x1b2238, 0, -0.02, 0.04); // cuff
  return g;
}
function redDot(g, y, z) {
  part(g, 0.045, 0.02, 0.09, DARK, 0, y - 0.035, z);
  part(g, 0.008, 0.05, 0.022, DARK, -0.024, y, z); part(g, 0.008, 0.05, 0.022, DARK, 0.024, y, z);
  part(g, 0.056, 0.008, 0.022, DARK, 0, y + 0.026, z);
  const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.045), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.12, depthWrite: false }));
  lens.position.set(0, y, z); g.add(lens);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0022, 10), new THREE.MeshBasicMaterial({ color: 0xff2a3a }));
  dot.position.set(0, y, z - 0.012); g.add(dot);
}
function ironSights(g, y, zr, zf) {
  part(g, 0.012, 0.025, 0.012, DARK, -0.011, y, zr); part(g, 0.012, 0.025, 0.012, DARK, 0.011, y, zr); // rear notch
  part(g, 0.006, 0.026, 0.01, DARK, 0, y, zf);
  const tip = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, 0.004), new THREE.MeshBasicMaterial({ color: 0x9bff6a })); tip.position.set(0, y + 0.011, zf - 0.006); g.add(tip);
}

export function buildViewmodel(w, sleeve = SLEEVE, withArms = true, optic = 'iron', reticle = null) {
  armsOn = withArms;
  const g = new THREE.Group(), c = w.color, rig = { rear: [], group: g, sightY: 0.1, adsZ: -0.36, tip: new THREE.Vector3(), mag: null, pump: null, bolt: null, cylinder: null };
  const STEEL = 0x2d2f35, BLUED = 0x24262c, WOOD = 0x8b5a2b, WOOD2 = 0x6b4220, POLY = 0x1d1e22, OLIVE = 0x56603c, TAN = 0xb59a6a;
  const guard = (z0, y, len = 0.09) => { part(g, 0.012, 0.012, len, STEEL, 0, y - 0.05, z0 - len / 2); part(g, 0.012, 0.05, 0.012, STEEL, 0, y - 0.025, z0 - len); };
  const curvedMag = (x, y, z, w2, segs, color, bend = 0.16, th = 0.075) => {
    const m = new THREE.Group(); m.position.set(x, y, z); g.add(m);
    let cy = 0, cz = 0;
    segs.forEach((h, i) => { const a = 0.08 + i * bend; part(m, w2, h, th, color, 0, cy - h / 2, cz, a); cy -= h * Math.cos(a) * 0.95; cz -= h * Math.sin(a) * 0.95; });
    return m;
  };
  switch (w.id) {
    case 'carbine': { // AK-pattern rifle
      part(g, 0.066, 0.085, 0.36, STEEL, 0, 0, -0.02);
      part(g, 0.062, 0.03, 0.34, BLUED, 0, 0.055, -0.01);
      part(g, 0.012, 0.016, 0.05, STEEL, 0.04, 0.03, -0.12); // charging handle
      part(g, 0.008, 0.05, 0.12, STEEL, 0.035, -0.01, 0.02); // selector lever
      part(g, 0.074, 0.075, 0.22, WOOD, 0, -0.008, -0.33);
      part(g, 0.05, 0.04, 0.2, WOOD2, 0, 0.055, -0.32); // upper handguard over gas tube
      cyl(g, 0.011, 0.34, BLUED, 0, 0.01, -0.55);
      cyl(g, 0.009, 0.14, BLUED, 0, 0.05, -0.5); // gas tube
      part(g, 0.024, 0.06, 0.03, BLUED, 0, 0.045, -0.63); part(g, 0.006, 0.03, 0.006, BLUED, 0, 0.087, -0.63); // front sight
      cyl(g, 0.017, 0.07, BLUED, 0, 0.01, -0.74); // muzzle brake
      rig.rear.push(part(g, 0.03, 0.02, 0.05, BLUED, 0, 0.07, -0.17), part(g, 0.004, 0.015, 0.004, BLUED, -0.006, 0.083, -0.15), part(g, 0.004, 0.015, 0.004, BLUED, 0.006, 0.083, -0.15));
      rig.mag = curvedMag(0, -0.04, -0.09, 0.042, [0.08, 0.075, 0.07], 0xa0542a, 0.22);
      part(g, 0.038, 0.1, 0.05, WOOD2, 0, -0.09, 0.1, -0.3);
      guard(0.06, -0.035);
      part(g, 0.048, 0.08, 0.28, WOOD, 0, -0.04, 0.3, 0.12);
      part(g, 0.05, 0.095, 0.02, POLY, 0, -0.06, 0.44, 0.12);
      rig.sightY = 0.087; rig.adsZ = -0.3; rig.tip.set(0, 0.01, -0.79);
      arm(g, 0.0, -0.1, 0.1, 1, sleeve); (rig.support = arm(g, -0.01, -0.05, -0.36, -1, sleeve)).rotation.z = 0.3;
      break;
    }
    case 'hornet': { // roller-delayed style SMG
      part(g, 0.058, 0.075, 0.32, POLY, 0, 0, -0.04);
      cyl(g, 0.012, 0.22, POLY, 0, 0.045, -0.26); // cocking tube
      part(g, 0.008, 0.03, 0.02, POLY, -0.03, 0.045, -0.27, 0, 0, 0.5); // cocking handle
      cyl(g, 0.034, 0.16, POLY, 0, -0.005, -0.27, 'z', 10); // tapered handguard
      cyl(g, 0.011, 0.07, BLUED, 0, 0.0, -0.38); cyl(g, 0.016, 0.04, BLUED, 0, 0.0, -0.43);
      const hood = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.004, 6, 12), M(POLY)); hood.position.set(0, 0.075, -0.33); g.add(hood); part(g, 0.004, 0.02, 0.004, POLY, 0, 0.068, -0.33);
      rig.rear.push(cyl(g, 0.016, 0.03, POLY, 0, 0.068, 0.07, 'x', 10)); // drum rear sight
      rig.mag = curvedMag(0, -0.035, -0.1, 0.03, [0.07, 0.07, 0.065], BLUED, 0.12, 0.06);
      part(g, 0.036, 0.1, 0.05, POLY, 0, -0.085, 0.07, -0.25);
      guard(0.04, -0.035, 0.07);
      part(g, 0.01, 0.01, 0.24, STEEL, -0.022, -0.005, 0.24); part(g, 0.01, 0.01, 0.24, STEEL, 0.022, -0.005, 0.24);
      part(g, 0.06, 0.09, 0.02, POLY, 0, -0.02, 0.36);
      rig.sightY = 0.075; rig.adsZ = -0.3; rig.tip.set(0, 0.0, -0.46);
      arm(g, 0.0, -0.1, 0.07, 1, sleeve); (rig.support = arm(g, -0.005, -0.05, -0.26, -1, sleeve)).rotation.z = 0.3;
      break;
    }
    case 'breacher': { // pump-action shotgun
      part(g, 0.066, 0.09, 0.3, BLUED, 0, 0, -0.02);
      part(g, 0.004, 0.03, 0.08, 0x6a6d75, 0.034, 0.005, -0.06); // ejection port edge
      cyl(g, 0.02, 0.56, BLUED, 0, 0.025, -0.45);
      part(g, 0.018, 0.008, 0.5, BLUED, 0, 0.047, -0.45); // vent rib
      cyl(g, 0.017, 0.44, STEEL, 0, -0.02, -0.39);
      cyl(g, 0.019, 0.03, STEEL, 0, -0.02, -0.62);
      rig.pump = new THREE.Group(); rig.pump.position.set(0, -0.022, -0.4); g.add(rig.pump);
      part(rig.pump, 0.068, 0.05, 0.19, WOOD, 0, 0, 0);
      for (let i = 0; i < 6; i++) part(rig.pump, 0.07, 0.006, 0.008, WOOD2, 0, -0.01, -0.07 + i * 0.028);
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), new THREE.MeshBasicMaterial({ color: 0xe8e0c0 })); bead.position.set(0, 0.056, -0.72); g.add(bead);
      guard(0.07, -0.04);
      part(g, 0.05, 0.09, 0.14, WOOD, 0, -0.065, 0.15, 0.5); // wrist
      part(g, 0.052, 0.11, 0.22, WOOD, 0, -0.07, 0.3, 0.16);
      part(g, 0.054, 0.12, 0.022, POLY, 0, -0.1, 0.41, 0.16); // recoil pad
      rig.sightY = 0.058; rig.adsZ = -0.32; rig.tip.set(0, 0.025, -0.74);
      arm(g, 0.0, -0.11, 0.12, 1, sleeve); rig.pumpHand = rig.support = arm(rig.pump, 0, -0.035, 0.02, -1, sleeve);
      break;
    }
    case 'longshot': { // bolt-action precision rifle
      part(g, 0.07, 0.085, 0.32, OLIVE, 0, -0.01, -0.06); // chassis
      part(g, 0.07, 0.065, 0.3, OLIVE, 0, -0.005, -0.36); // fore-end
      cyl(g, 0.026, 0.3, BLUED, 0, 0.035, -0.04); // receiver
      cyl(g, 0.017, 0.62, BLUED, 0, 0.035, -0.6, 'z', 10);
      part(g, 0.045, 0.04, 0.09, BLUED, 0, 0.035, -0.94); for (const s of [-1, 1]) part(g, 0.004, 0.026, 0.05, 0x111111, s * 0.0225, 0.035, -0.94); // muzzle brake
      part(g, 0.02, 0.012, 0.22, BLUED, 0, 0.065, -0.05); // rail
      cyl(g, 0.026, 0.34, POLY, 0, 0.105, -0.06); cyl(g, 0.038, 0.09, POLY, 0, 0.105, -0.27); cyl(g, 0.032, 0.06, POLY, 0, 0.105, 0.12);
      cyl(g, 0.013, 0.025, POLY, 0, 0.14, -0.06, 'y'); cyl(g, 0.013, 0.025, POLY, 0.032, 0.105, -0.06, 'x'); // turrets
      for (const z of [-0.14, 0.03]) part(g, 0.05, 0.03, 0.025, BLUED, 0, 0.08, z);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.034, 16), new THREE.MeshBasicMaterial({ color: 0x4fb4e0 })); lens.position.set(0, 0.105, -0.316); lens.rotation.y = Math.PI; g.add(lens);
      rig.bolt = new THREE.Group(); rig.bolt.position.set(0.03, 0.035, 0.05); g.add(rig.bolt);
      part(rig.bolt, 0.05, 0.01, 0.01, STEEL, 0.025, 0, 0); const knob = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), M(POLY)); knob.position.set(0.05, 0, 0); rig.bolt.add(knob);
      rig.mag = part(g, 0.045, 0.07, 0.08, POLY, 0, -0.08, -0.08);
      guard(0.04, -0.05);
      part(g, 0.04, 0.11, 0.05, OLIVE, 0, -0.1, 0.1, -0.2); // grip
      part(g, 0.06, 0.03, 0.26, OLIVE, 0, 0.02, 0.28); part(g, 0.06, 0.03, 0.2, OLIVE, 0, -0.12, 0.31); part(g, 0.06, 0.16, 0.03, OLIVE, 0, -0.05, 0.42); // thumbhole stock
      part(g, 0.05, 0.03, 0.12, OLIVE, 0, 0.05, 0.25); // cheek rest
      part(g, 0.012, 0.012, 0.16, STEEL, -0.02, -0.05, -0.43); part(g, 0.012, 0.012, 0.16, STEEL, 0.02, -0.05, -0.43); // folded bipod
      rig.sightY = 0.105; rig.adsZ = -0.3; rig.tip.set(0, 0.035, -0.99);
      arm(g, 0.0, -0.11, 0.12, 1, sleeve); (rig.support = arm(g, -0.01, -0.06, -0.36, -1, sleeve)).rotation.z = 0.3;
      break;
    }
    case 'anvil': { // belt-fed squad automatic
      part(g, 0.08, 0.11, 0.42, BLUED, 0, 0, -0.02);
      part(g, 0.085, 0.03, 0.2, STEEL, 0, 0.07, -0.08); // feed cover
      part(g, 0.016, 0.05, 0.016, STEEL, 0, 0.095, -0.2); part(g, 0.016, 0.05, 0.016, STEEL, 0, 0.095, -0.06); part(g, 0.016, 0.014, 0.17, STEEL, 0, 0.125, -0.13); // carry handle
      part(g, 0.07, 0.06, 0.2, POLY, 0, -0.01, -0.33); // handguard
      cyl(g, 0.017, 0.42, BLUED, 0, 0.02, -0.6); part(g, 0.05, 0.02, 0.26, STEEL, 0, 0.045, -0.55); // heat shield
      for (let i = 0; i < 5; i++) part(g, 0.05, 0.004, 0.02, BLUED, 0, 0.056, -0.45 - i * 0.05);
      cyl(g, 0.022, 0.07, BLUED, 0, 0.02, -0.84);
      part(g, 0.02, 0.05, 0.02, BLUED, 0, 0.06, -0.78);
      rig.mag = new THREE.Group(); rig.mag.position.set(-0.05, -0.1, -0.05); g.add(rig.mag);
      part(rig.mag, 0.1, 0.13, 0.15, OLIVE, 0, 0, 0); part(rig.mag, 0.1, 0.02, 0.15, 0x4a5233, 0, 0.07, 0);
      for (const s of [-1, 1]) { const leg = part(g, 0.012, 0.012, 0.22, STEEL, s * 0.03, -0.02, -0.6); leg.rotation.y = s * 0.05; }
      part(g, 0.04, 0.11, 0.05, POLY, 0, -0.1, 0.1, -0.28);
      guard(0.06, -0.05);
      part(g, 0.03, 0.012, 0.28, STEEL, 0, 0.0, 0.3); part(g, 0.03, 0.012, 0.28, STEEL, 0, -0.09, 0.3, 0.1); part(g, 0.05, 0.12, 0.03, POLY, 0, -0.045, 0.44); // skeleton stock
      rig.rear.push(part(g, 0.024, 0.03, 0.02, STEEL, 0, 0.098, 0.04), part(g, 0.004, 0.012, 0.004, STEEL, 0, 0.118, 0.04));
      rig.sightY = 0.11; rig.adsZ = -0.38; rig.tip.set(0, 0.02, -0.88);
      arm(g, 0.0, -0.13, 0.12, 1, sleeve); (rig.support = arm(g, 0.0, -0.06, -0.34, -1, sleeve)).rotation.z = 0.4;
      break;
    }
    case 'ranger': { // battle-rifle marksman
      part(g, 0.07, 0.07, 0.7, WOOD, 0, -0.02, -0.17); // full-length wood stock
      part(g, 0.058, 0.055, 0.28, STEEL, 0, 0.035, -0.04); // receiver
      part(g, 0.04, 0.03, 0.16, WOOD2, 0, 0.045, -0.32); // upper handguard
      cyl(g, 0.012, 0.36, BLUED, 0, 0.03, -0.62); cyl(g, 0.01, 0.2, BLUED, 0, -0.005, -0.6); // barrel + gas cylinder
      part(g, 0.02, 0.03, 0.03, BLUED, 0, 0.012, -0.72);
      cyl(g, 0.016, 0.07, BLUED, 0, 0.03, -0.83); part(g, 0.01, 0.035, 0.01, BLUED, 0, 0.055, -0.8);
      part(g, 0.01, 0.016, 0.09, STEEL, 0.035, 0.05, -0.08); // op rod
      rig.rear.push(part(g, 0.03, 0.026, 0.03, STEEL, 0, 0.075, 0.06), part(g, 0.004, 0.012, 0.004, STEEL, 0, 0.092, 0.06)); // peep sight
      rig.mag = part(g, 0.045, 0.11, 0.08, BLUED, 0, -0.1, -0.12, 0.08);
      guard(0.05, -0.05);
      part(g, 0.05, 0.1, 0.12, WOOD, 0, -0.07, 0.15, 0.55);
      part(g, 0.055, 0.11, 0.26, WOOD, 0, -0.06, 0.3, 0.14);
      part(g, 0.056, 0.12, 0.02, STEEL, 0, -0.09, 0.42, 0.14);
      rig.sightY = 0.089; rig.adsZ = -0.33; rig.tip.set(0, 0.03, -0.87);
      arm(g, 0.0, -0.1, 0.11, 1, sleeve); (rig.support = arm(g, -0.01, -0.06, -0.42, -1, sleeve)).rotation.z = 0.3;
      break;
    }
    case 'bulldog': { // six-shot revolver
      part(g, 0.04, 0.07, 0.12, BLUED, 0, 0, -0.02); // frame
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.2, 8), M(BLUED)); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.018, -0.18); g.add(barrel);
      part(g, 0.016, 0.012, 0.2, BLUED, 0, 0.038, -0.18); // top rib
      cyl(g, 0.007, 0.15, STEEL, 0, -0.008, -0.15); cyl(g, 0.01, 0.02, STEEL, 0, -0.008, -0.235); // ejector rod
      rig.cylinder = new THREE.Group(); rig.cylinder.position.set(0, 0.0, -0.03); g.add(rig.cylinder);
      cyl(rig.cylinder, 0.033, 0.07, STEEL, 0, 0, 0, 'z', 12);
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + Math.PI / 6; cyl(rig.cylinder, 0.007, 0.072, BLUED, Math.cos(a) * 0.033, Math.sin(a) * 0.033, 0, 'z', 6); }
      part(g, 0.012, 0.035, 0.025, BLUED, 0, 0.04, 0.045, -0.5); // hammer
      part(g, 0.036, 0.11, 0.05, WOOD, 0, -0.085, 0.055, -0.35); part(g, 0.038, 0.04, 0.05, WOOD2, 0, -0.14, 0.075, -0.5);
      guard(0.03, -0.03, 0.05);
      part(g, 0.004, 0.018, 0.012, BLUED, 0, 0.05, -0.27); rig.rear.push(part(g, 0.006, 0.012, 0.008, BLUED, -0.007, 0.05, 0.025), part(g, 0.006, 0.012, 0.008, BLUED, 0.007, 0.05, 0.025));
      rig.sightY = 0.056; rig.adsZ = -0.3; rig.tip.set(0, 0.018, -0.29);
      arm(g, 0.0, -0.1, 0.06, 1, sleeve); (rig.support = arm(g, -0.035, -0.12, 0.05, -1, sleeve)).rotation.set(0, 0.5, 0.4);
      break;
    }
  }
  const rail = RAILS[w.id], o = OPTICS[optic];
  if (rail && o && o.h) {
    const og = buildOptic(optic, reticle); og.position.set(0, rail.y, rail.z); g.add(og);
    rig.sightY = rail.y + o.h; rig.adsZ = Math.min(rig.adsZ, -0.28) - (optic === 'prism' ? 0.02 : 0);
    rig.rear.forEach(m => (m.visible = false));
  }
  rig.optic = optic;
  const flash = new THREE.Group();
  const fm = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (let i = 0; i < 3; i++) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.05), fm); pl.rotation.z = i * Math.PI / 3; flash.add(pl); }
  const core = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.09), fm); flash.add(core);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.16, 8, 1, true), fm); cone.rotation.x = -Math.PI / 2; cone.position.z = -0.07; flash.add(cone);
  flash.position.copy(rig.tip); flash.visible = false; g.add(flash);
  rig.flash = flash;
  g.traverse(o => { o.frustumCulled = false; });
  return rig;
}

// third-person gun silhouette for bots
export function worldGun(w) {
  const g = new THREE.Group(), c = w.color;
  const len = { carbine: 0.75, hornet: 0.55, breacher: 0.8, longshot: 1.05, anvil: 0.9, ranger: 0.85, bulldog: 0.35 }[w.id] || 0.7;
  part(g, 0.09, 0.12, len * 0.6, c, 0, 0, 0);
  part(g, 0.05, 0.05, len * 0.45, DARK, 0, 0.02, -len * 0.45);
  part(g, 0.05, 0.12, 0.06, DARK, 0, -0.1, 0.02);
  if (w.id === 'longshot') cyl(g, 0.035, 0.25, DARK, 0, 0.1, 0);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// ---------------------------------------------------------------- optics
export const OPTICS = {
  iron: { name: 'Iron sights' },
  dot: { name: 'Red dot', h: 0.036, fov: -5 },
  holo: { name: 'Holo', h: 0.04, fov: -5 },
  prism: { name: '3x Prism', h: 0.045, fov: 30, abs: true },
  mini: { name: 'Mini dot', h: 0.03, fov: -3 },
  scope8: { name: '8x Scope', fov: 22, abs: true },
  scope4: { name: '4x Scope', fov: 36, abs: true },
};
export const OPTIC_SLOTS = {
  carbine: ['iron', 'dot', 'holo', 'prism'], hornet: ['iron', 'dot', 'holo'], breacher: ['iron', 'dot', 'holo'],
  anvil: ['iron', 'dot', 'holo', 'prism'], ranger: ['iron', 'dot', 'holo', 'prism'], bulldog: ['iron', 'mini'], longshot: ['scope8', 'scope4'],
};
const RAILS = { carbine: { y: 0.07, z: -0.07 }, hornet: { y: 0.042, z: -0.06 }, breacher: { y: 0.046, z: -0.05 }, anvil: { y: 0.133, z: -0.13 }, ranger: { y: 0.064, z: -0.03 }, bulldog: { y: 0.044, z: -0.14 } };
export function opticFov(w, optic) {
  const o = OPTICS[optic];
  if (!o || o.fov === undefined) return w.adsFov;
  return o.abs ? o.fov : w.adsFov + o.fov;
}
export const RETICLE_SHAPES = ['dot', 'circle', 'chevron', 'cross', 'ring'];
export const RETICLE_COLORS = { Red: '#ff2b3a', Green: '#3dff6e', Yellow: '#ffe14d', Cyan: '#3de8ff', Pink: '#ff5dd8', White: '#ffffff' };
const retCache = new Map();
export function reticleTexture(shape, color) {
  const k = shape + color; if (retCache.has(k)) return retCache.get(k);
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.strokeStyle = g.fillStyle = color; g.shadowColor = color; g.shadowBlur = 10; g.lineCap = 'round';
  const dot = r => { g.beginPath(); g.arc(64, 64, r, 0, Math.PI * 2); g.fill(); };
  if (shape === 'dot') dot(9);
  if (shape === 'circle') { g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 44, 0, Math.PI * 2); g.stroke(); dot(6); }
  if (shape === 'chevron') { g.lineWidth = 8; g.beginPath(); g.moveTo(36, 86); g.lineTo(64, 58); g.lineTo(92, 86); g.stroke(); }
  if (shape === 'cross') { g.lineWidth = 6; for (const [a, b, x, y] of [[64, 14, 64, 46], [64, 82, 64, 114], [14, 64, 46, 64], [82, 64, 114, 64]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(x, y); g.stroke(); } dot(5); }
  if (shape === 'ring') { g.lineWidth = 10; g.beginPath(); g.arc(64, 64, 26, 0, Math.PI * 2); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; retCache.set(k, t); return t;
}
export function reticleDataURL(shape, color) { return reticleTexture(shape, color).image.toDataURL(); }
function buildOptic(type, reticle) {
  const g = new THREE.Group(), BODY = 0x1f2024, h = OPTICS[type].h;
  const glass = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide });
  const retMat = reticle ? new THREE.MeshBasicMaterial({ map: reticle, transparent: true, depthWrite: false }) : null;
  const plane = (w2, h2, mat, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w2, h2), mat); m.position.set(0, h, z); g.add(m); return m; };
  if (type === 'dot' || type === 'mini') {
    const r = type === 'mini' ? 0.017 : 0.022, L = type === 'mini' ? 0.035 : 0.05;
    part(g, 0.026, h - r + 0.004, L * 1.1, BODY, 0, (h - r) / 2, 0);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 18, 1, true), new THREE.MeshLambertMaterial({ color: BODY, side: THREE.DoubleSide }));
    tube.rotation.x = Math.PI / 2; tube.position.set(0, h, 0); g.add(tube);
    for (const z of [-L / 2, L / 2]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.004, 6, 18), M(BODY)); ring.position.set(0, h, z); g.add(ring); }
    cyl(g, 0.006, 0.012, BODY, 0.024, h, 0, 'x', 8);
    plane(r * 1.9, r * 1.9, glass, -L / 2);
    if (retMat) plane(0.014, 0.014, retMat, -L / 2 + 0.002);
  } else if (type === 'holo') {
    part(g, 0.036, 0.014, 0.085, BODY, 0, 0.007, 0);
    part(g, 0.038, 0.022, 0.04, BODY, 0, 0.022, 0.025); // battery housing
    part(g, 0.007, 0.05, 0.012, BODY, -0.026, h - 0.002, -0.02); part(g, 0.007, 0.05, 0.012, BODY, 0.026, h - 0.002, -0.02);
    part(g, 0.06, 0.008, 0.03, BODY, 0, h + 0.026, -0.012);
    plane(0.046, 0.038, glass, -0.02);
    if (retMat) plane(0.03, 0.03, retMat, -0.019);
  } else if (type === 'prism') {
    part(g, 0.03, h - 0.025, 0.07, BODY, 0, (h - 0.025) / 2, 0);
    part(g, 0.056, 0.007, 0.1, BODY, 0, h + 0.026, 0); part(g, 0.056, 0.007, 0.1, BODY, 0, h - 0.026, 0);
    part(g, 0.007, 0.052, 0.1, BODY, -0.026, h, 0); part(g, 0.007, 0.052, 0.1, BODY, 0.026, h, 0);
    cyl(g, 0.009, 0.014, BODY, 0, h + 0.035, 0, 'y', 8); cyl(g, 0.009, 0.014, BODY, 0.036, h, 0, 'x', 8);
    plane(0.046, 0.046, glass, -0.05);
    if (retMat) plane(0.018, 0.018, retMat, 0.03);
  }
  g.traverse(o => { o.frustumCulled = false; });
  return g;
}
