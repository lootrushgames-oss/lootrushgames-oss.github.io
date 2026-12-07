// Propwash world rendering: sky, ocean, clouds, lagoons, particles, trails.
import * as THREE from 'three';

export const WATER_Y = -6;

export const PALETTES = [
  { name: 'Golden Hour', zenith: '#2f6fd0', mid: '#8ec3f0', horizon: '#ffd2a0', sun: '#fff1d6', sunI: 3.0, sunDir: [-0.55, 0.42, -0.72],
    deep: '#145d8f', shallow: '#3cc9c4', hemiSky: '#d4e8ff', hemiGround: '#6b7f6a', hemiI: 1.25, cloud: '#fff3e2', cloudShade: '#d9b8c8', exposure: 1.0 },
  { name: 'Bright Morning', zenith: '#3b8fe8', mid: '#9fd4fb', horizon: '#e6f6ff', sun: '#ffffff', sunI: 3.2, sunDir: [0.45, 0.62, -0.64],
    deep: '#0f6aa6', shallow: '#46dccf', hemiSky: '#e3f3ff', hemiGround: '#6f8a72', hemiI: 1.35, cloud: '#ffffff', cloudShade: '#b9cbe4', exposure: 1.0 },
  { name: 'Candy Sunset', zenith: '#4e3d95', mid: '#d68aa6', horizon: '#ffa070', sun: '#ffc79a', sunI: 2.6, sunDir: [0.5, 0.22, -0.84],
    deep: '#2b3f86', shallow: '#d77fa3', hemiSky: '#ffc9d6', hemiGround: '#5b4a6a', hemiI: 1.15, cloud: '#ffd7c9', cloudShade: '#a77bb3', exposure: 1.05 },
  { name: 'Lantern Dusk', zenith: '#151c46', mid: '#5b4f8f', horizon: '#ef8d7d', sun: '#ffb58a', sunI: 1.9, sunDir: [-0.6, 0.12, -0.79],
    deep: '#0e2148', shallow: '#3f6f9e', hemiSky: '#8e95d6', hemiGround: '#3a3550', hemiI: 1.0, cloud: '#f7c6c0', cloudShade: '#5d5a92', exposure: 1.1 },
];

const col = h => new THREE.Color(h);

// ---------- sky ----------
function makeSky() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uZenith: { value: col('#000') }, uMid: { value: col('#000') }, uHorizon: { value: col('#000') }, uSun: { value: col('#fff') }, uSunDir: { value: new THREE.Vector3(0, 1, 0) } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position = p.xyww; }`,
    fragmentShader: `uniform vec3 uZenith, uMid, uHorizon, uSun, uSunDir; varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        float hh = clamp(h, 0., 1.);
        vec3 c = mix(uHorizon, uMid, smoothstep(0.0, 0.16, hh));
        c = mix(c, uZenith, smoothstep(0.12, 0.75, hh));
        c = mix(c, uHorizon * 0.92, smoothstep(0.0, -0.25, h));
        float s = max(dot(d, normalize(uSunDir)), 0.);
        c += uSun * (pow(s, 900.) * 14. + pow(s, 64.) * 0.45 + pow(s, 6.) * 0.22);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 16), mat);
  m.frustumCulled = false; m.renderOrder = -10;
  return m;
}

// ---------- ocean ----------
function makeOcean() {
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 }, uDeep: { value: col('#000') }, uShallow: { value: col('#000') }, uZenith: { value: col('#000') }, uHorizon: { value: col('#000') },
      uSun: { value: col('#fff') }, uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    }]),
    vertexShader: `varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){ vec4 wp = modelMatrix * vec4(position, 1.); vW = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uTime; uniform vec3 uDeep, uShallow, uZenith, uHorizon, uSun, uSunDir; varying vec3 vW;
      #include <fog_pars_fragment>
      vec2 hash2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453) * 2. - 1.; }
      float gnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.-2.*f);
        return mix(mix(dot(hash2(i), f), dot(hash2(i + vec2(1,0)), f - vec2(1,0)), u.x), mix(dot(hash2(i + vec2(0,1)), f - vec2(0,1)), dot(hash2(i + vec2(1,1)), f - vec2(1,1)), u.x), u.y); }
      float hgt(vec2 p){
        float t = uTime;
        float h = 0.;
        h += sin(dot(p, vec2(0.12, 0.05)) + t * 1.1) * 0.30;
        h += sin(dot(p, vec2(-0.07, 0.16)) + t * 1.4) * 0.22;
        h += gnoise(p * 0.18 + vec2(t * 0.15, t * 0.1)) * 0.5;
        h += gnoise(p * 0.55 - vec2(t * 0.25, -t * 0.2)) * 0.18;
        h += gnoise(p * 1.6 + vec2(t * 0.6, t * 0.4)) * 0.05;
        return h;
      }
      void main(){
        vec2 p = vW.xz;
        float dist = length(cameraPosition - vW);
        float e = 0.15 + dist * 0.002;
        float hx = hgt(p + vec2(e, 0.)) - hgt(p - vec2(e, 0.));
        float hz = hgt(p + vec2(0., e)) - hgt(p - vec2(0., e));
        float amp = 1.0 / (1.0 + dist * 0.004);
        vec3 n = normalize(vec3(-hx * amp, 2. * e, -hz * amp));
        vec3 V = normalize(cameraPosition - vW);
        float fres = 0.03 + 0.97 * pow(1. - max(dot(n, V), 0.), 5.);
        vec3 R = reflect(-V, n);
        vec3 sky = mix(uHorizon, uZenith, pow(clamp(R.y, 0., 1.), 0.5));
        float body = clamp(0.5 + hgt(p * 0.5) * 0.6, 0., 1.);
        vec3 water = mix(uDeep, mix(uDeep, uShallow, 0.55), body * 0.6);
        vec3 c = mix(water, sky, fres * 0.85);
        vec3 L = normalize(uSunDir);
        float s = max(dot(R, L), 0.);
        c += uSun * (pow(s, 700.) * 3.5 + pow(s, 60.) * 0.12);
        // sparkles
        float sp = gnoise(p * 3.0 + uTime * 2.0);
        c += uSun * smoothstep(0.44, 0.5, sp) * pow(s, 10.) * 0.45;
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    fog: true,
  });
  const g = new THREE.PlaneGeometry(6000, 6000, 1, 1); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, mat);
  m.position.y = WATER_Y;
  return m;
}

// ---------- textures ----------
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function cloudTexture(seed) {
  let s = seed;
  const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return canvasTex(512, 256, (g, w, h) => {
    const puffs = [];
    for (let i = 0; i < 22; i++) {
      const x = w * (0.18 + R() * 0.64), r = h * (0.12 + R() * 0.2);
      const y = h * 0.62 - r * (0.3 + R() * 0.9) * (1 - Math.abs(x / w - 0.5) * 1.2);
      puffs.push([x, y, r]);
    }
    // shade pass then light pass
    for (const [x, y, r] of puffs) {
      const gr = g.createRadialGradient(x, y + r * 0.35, r * 0.1, x, y + r * 0.35, r * 1.05);
      gr.addColorStop(0, 'rgba(150,150,175,0.55)'); gr.addColorStop(1, 'rgba(150,150,175,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y + r * 0.35, r * 1.05, 0, 7); g.fill();
    }
    for (const [x, y, r] of puffs) {
      const gr = g.createRadialGradient(x - r * 0.2, y - r * 0.3, r * 0.05, x, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
  });
}

export function softDot() {
  return canvasTex(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  });
}

function lagoonTexture() {
  return canvasTex(256, 256, (g) => {
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0.0, 'rgba(110,235,220,1)');
    gr.addColorStop(0.50, 'rgba(110,235,220,0.95)');
    gr.addColorStop(0.56, 'rgba(255,255,255,0.95)');
    gr.addColorStop(0.60, 'rgba(160,245,235,0.8)');
    gr.addColorStop(0.66, 'rgba(255,255,255,0.45)');
    gr.addColorStop(0.72, 'rgba(90,215,210,0.5)');
    gr.addColorStop(1.0, 'rgba(60,190,200,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  });
}

// ---------- particles (one draw call) ----------
export class Particles {
  constructor(max = 600) {
    this.max = max; this.n = 0;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.colr = new Float32Array(max * 3); this.size = new Float32Array(max); this.alpha = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.maxLife = new Float32Array(max); this.grow = new Float32Array(max); this.grav = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.colr, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTex: { value: softDot() }, uScale: { value: 400 } },
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA;
        uniform float uScale; void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.); gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D uTex; varying vec3 vC; varying float vA; void main(){ vec4 t = texture2D(uTex, gl_PointCoord); gl_FragColor = vec4(vC, t.a * vA); }`,
      transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 5;
    this.g = g;
  }
  emit(p, v, color, size, life, opts = {}) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.pos.set([p.x, p.y, p.z], i * 3); this.vel.set([v.x, v.y, v.z], i * 3);
    const c = color.isColor ? color : col(color);
    this.colr.set([c.r, c.g, c.b], i * 3);
    this.size[i] = size; this.life[i] = life; this.maxLife[i] = life; this.alpha[i] = 1;
    this.grow[i] = opts.grow ?? 0; this.grav[i] = opts.grav ?? 0;
  }
  burst(p, n, color, speed, size, life, opts = {}) {
    for (let k = 0; k < n; k++) {
      const d = new THREE.Vector3(Math.random() - 0.5, (Math.random() - 0.5) * (opts.flat ? 0.3 : 1) + (opts.up || 0), Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.6));
      this.emit(p, d, color, size * (0.6 + Math.random() * 0.8), life * (0.6 + Math.random() * 0.6), opts);
    }
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        const j = --this.n;
        if (i !== j) {
          for (const [a, k] of [[this.pos, 3], [this.vel, 3], [this.colr, 3]]) a.copyWithin(i * k, j * k, j * k + k);
          for (const a of [this.size, this.life, this.maxLife, this.alpha, this.grow, this.grav]) a[i] = a[j];
        }
        i--; continue;
      }
      const k = i * 3;
      this.vel[k + 1] -= this.grav[i] * dt;
      const damp = Math.exp(-1.6 * dt);
      this.vel[k] *= damp; this.vel[k + 1] *= damp; this.vel[k + 2] *= damp;
      this.pos[k] += this.vel[k] * dt; this.pos[k + 1] += this.vel[k + 1] * dt; this.pos[k + 2] += this.vel[k + 2] * dt;
      this.size[i] += this.grow[i] * dt;
      const t = this.life[i] / this.maxLife[i];
      this.alpha[i] = Math.min(1, t * 2.5);
    }
    this.g.setDrawRange(0, this.n);
    for (const a of ['position', 'color', 'size', 'alpha']) this.g.attributes[a].needsUpdate = true;
  }
}

// ---------- ribbon trail ----------
export class Trail {
  constructor(n = 40, width = 0.18, color = '#ffffff', opacity = 0.6) {
    this.n = n; this.width = width; this.pts = []; this.on = true;
    const g = new THREE.BufferGeometry();
    this.posA = new Float32Array(n * 2 * 3); this.fade = new Float32Array(n * 2);
    const idx = [];
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    g.setAttribute('position', new THREE.BufferAttribute(this.posA, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('fade', new THREE.BufferAttribute(this.fade, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: col(color) }, uOpacity: { value: opacity } },
      vertexShader: `attribute float fade; varying float vF; void main(){ vF = fade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying float vF; void main(){ gl_FragColor = vec4(uColor, vF * vF * uOpacity); }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.g = g;
  }
  reset() { this.pts.length = 0; }
  push(p, up) {
    this.pts.unshift({ p: p.clone(), up: up.clone() });
    if (this.pts.length > this.n) this.pts.pop();
    const m = this.pts.length;
    for (let i = 0; i < this.n; i++) {
      const q = this.pts[Math.min(i, m - 1)];
      const w = this.width * (1 - i / this.n);
      const f = this.on && i < m ? (1 - i / this.n) : 0;
      this.posA.set([q.p.x + q.up.x * w, q.p.y + q.up.y * w, q.p.z + q.up.z * w], i * 6);
      this.posA.set([q.p.x - q.up.x * w, q.p.y - q.up.y * w, q.p.z - q.up.z * w], i * 6 + 3);
      this.fade[i * 2] = f; this.fade[i * 2 + 1] = f;
    }
    this.g.attributes.position.needsUpdate = true; this.g.attributes.fade.needsUpdate = true;
  }
}

// ---------- world ----------
export function createWorld(renderer) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xffffff, 260, 1700);
  const sky = makeSky(); scene.add(sky);
  const ocean = makeOcean(); scene.add(ocean);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x445544, 1.2); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26; sc.near = 1; sc.far = 160;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  // clouds
  const cloudTex = [cloudTexture(11), cloudTexture(29), cloudTexture(57)];
  const clouds = new THREE.Group(); scene.add(clouds);
  const cloudMats = cloudTex.map(t => new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false }));
  const cloudList = [];
  const rand = (a, b) => a + Math.random() * (b - a);
  for (let i = 0; i < 38; i++) {
    const s = new THREE.Sprite(cloudMats[i % 3]);
    const far = i < 22;
    const ang = rand(-Math.PI, Math.PI), d = far ? rand(900, 1500) : rand(160, 600);
    s.position.set(Math.sin(ang) * d, far ? rand(60, 260) : rand(45, 120), -Math.cos(ang) * d * 0.6 - (far ? 200 : rand(0, 1600)));
    const w = far ? rand(180, 360) : rand(45, 100);
    s.scale.set(w, w * 0.5, 1);
    s.userData = { far, base: s.position.clone(), drift: rand(0.5, 2) };
    clouds.add(s); cloudList.push(s);
  }

  // lagoons (shallow water + surf ring) under each island
  const lagoonMat = new THREE.MeshBasicMaterial({ map: lagoonTexture(), transparent: true, depthWrite: false, fog: true, toneMapped: true, polygonOffset: true, polygonOffsetFactor: -2 });
  const lagoonGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  let lagoons = null;
  function setLagoons(list) {
    if (lagoons) { scene.remove(lagoons); lagoons.dispose(); }
    lagoons = new THREE.InstancedMesh(lagoonGeo, lagoonMat, Math.max(1, list.length));
    const m = new THREE.Matrix4();
    list.forEach((l, i) => { m.compose(new THREE.Vector3(l.x, WATER_Y + 0.05, l.z), new THREE.Quaternion(), new THREE.Vector3(l.r * 2, 1, l.r * 2)); lagoons.setMatrixAt(i, m); });
    lagoons.count = list.length; lagoons.renderOrder = 1;
    scene.add(lagoons);
  }

  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null;
  let palette = PALETTES[0];
  const sunDir = new THREE.Vector3();

  function setPalette(i) {
    const P = palette = PALETTES[i % PALETTES.length];
    sunDir.set(...P.sunDir).normalize();
    for (const m of [sky.material, ocean.material]) {
      if (m.uniforms.uZenith) m.uniforms.uZenith.value.set(P.zenith);
      if (m.uniforms.uHorizon) m.uniforms.uHorizon.value.set(P.horizon);
      if (m.uniforms.uMid) m.uniforms.uMid.value.set(P.mid);
      m.uniforms.uSun.value.set(P.sun);
      m.uniforms.uSunDir.value.copy(sunDir);
    }
    ocean.material.uniforms.uDeep.value.set(P.deep);
    ocean.material.uniforms.uShallow.value.set(P.shallow);
    scene.fog.color.set(P.horizon).lerp(col(P.zenith), 0.18);
    hemi.color.set(P.hemiSky); hemi.groundColor.set(P.hemiGround); hemi.intensity = P.hemiI;
    sun.color.set(P.sun); sun.intensity = P.sunI;
    renderer.toneMappingExposure = P.exposure;
    const cc = col(P.cloud), cs = col(P.cloudShade);
    cloudMats.forEach((m, k) => m.color.copy(cc).lerp(cs, k * 0.12));
    for (const s of cloudList) if (s.userData.far) s.material.color; // shared
    lagoonMat.color.set('#ffffff').lerp(col(P.shallow), 0.25);
    // environment map from the sky only
    const envScene = new THREE.Scene();
    const s2 = makeSky(); s2.material.uniforms = sky.material.uniforms; s2.scale.setScalar(0.02);
    envScene.add(s2);
    if (envRT) envRT.dispose();
    envRT = pmrem.fromScene(envScene, 0.04);
    s2.geometry.dispose(); s2.material.dispose();
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.75;
  }

  function update(dt, t, focus, camera) {
    ocean.material.uniforms.uTime.value = t;
    sky.position.copy(camera.position);
    ocean.position.x = Math.round(focus.x / 100) * 100; ocean.position.z = Math.round(focus.z / 100) * 100;
    sun.position.copy(focus).addScaledVector(sunDir, 80);
    sun.target.position.copy(focus);
    for (const s of cloudList) {
      const u = s.userData;
      if (u.far) { s.position.set(u.base.x + camera.position.x, u.base.y, u.base.z + camera.position.z); }
      else {
        s.position.x = u.base.x + Math.sin(t * 0.02 * u.drift) * 20;
        if (s.position.z > camera.position.z + 60) { u.base.z -= 1700; s.position.z = u.base.z; }
      }
    }
  }

  return { scene, sky, ocean, sun, hemi, setPalette, update, setLagoons, get palette() { return palette; } };
}
