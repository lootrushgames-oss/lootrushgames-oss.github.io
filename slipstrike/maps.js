// Map definitions. Each build() uses the world helpers; bounds feed the nav graph.
import * as THREE from 'three';
import { box, stairs, building, container, barrel, tank, palm, lamp, pipe, decor, flatMat } from './world.js';

const perimeter = (hx, hz, h, color, kind, groundColor, groundKind) => {
  box(0, -1, 0, 2 * hx + 2, 1, 2 * hz + 2, groundColor, groundKind);
  box(0, 0, -hz - 0.5, 2 * hx + 2, h, 1, color, kind); box(0, 0, hz + 0.5, 2 * hx + 2, h, 1, color, kind);
  box(-hx - 0.5, 0, 0, 1, h, 2 * hz, color, kind); box(hx + 0.5, 0, 0, 1, h, 2 * hz, color, kind);
};

export const MAPS = [
  // ------------------------------------------------------------ Sunset Gridyard
  {
    id: 'gridyard', name: 'Sunset Gridyard', blurb: 'Pastel arena. Tower, rooftops, sky bridges.',
    bounds: [-36, 36, -36, 36], surface: 'tile',
    sky: [0x2e2260, 0xff9466, 0xffd28a], fog: [0xf0a07e, 45, 150], sun: [0xfff0d8, 2.4, [-30, 50, -40]], hemi: [0xffe3cf, 0x5b4b8a, 1.5], sunDisc: 0xfff1c4,
    spawns: [[-30, -8], [30, 8], [-30, 8], [30, -8], [-8, -30], [8, 30], [8, -30], [-8, 30], [-15, 0], [15, 0], [0, -15], [0, 15]],
    build() {
      const C = { ground: 0xcf9fb8, wall: 0x5b4b8a, tower: 0x7fd1c7, bld: 0xf2c57c, crate: 0xff8a5c, bridge: 0x3fb8af, cover: 0xa58bd8, step: 0xe7d9f2 };
      perimeter(36, 36, 7, C.wall, 'grid', C.ground, 'grid');
      box(0, 0, 0, 10, 3, 10, C.tower);
      stairs(5, 0, 1, 0, 6, 0.5, 0.8, 3, C.step, 'grid'); stairs(-5, 0, -1, 0, 6, 0.5, 0.8, 3, C.step, 'grid');
      box(-3, 3, -3, 1.4, 1.1, 1.4, C.crate); box(3, 3, 3, 1.4, 1.1, 1.4, C.crate);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        box(sx * 24, 0, sz * 24, 10, 4.5, 10, C.bld);
        stairs(sx * 19, sz * 27, -sx, 0, 9, 0.5, 0.75, 2.5, C.step, 'grid');
      }
      for (const sz of [-1, 1]) {
        box(0, 4.1, sz * 24, 38, 0.4, 3, C.bridge);
        box(-8, 0, sz * 24, 0.8, 4.1, 0.8, C.wall); box(8, 0, sz * 24, 0.8, 4.1, 0.8, C.wall);
        box(-6, 0, sz * 19, 5, 1.3, 0.6, C.cover); box(6, 0, sz * 19, 5, 1.3, 0.6, C.cover);
      }
      for (const sx of [-1, 1]) {
        box(sx * 24, 0, -4, 6, 2.2, 0.6, C.cover); box(sx * 24, 0, 4, 6, 2.2, 0.6, C.cover);
        box(sx * 26.7, 0, 0, 0.6, 2.2, 8.6, C.cover);
      }
      for (const [x, z, s] of [[-12, -8, 1.6], [12, 8, 1.6], [-12, 10, 2], [12, -10, 2], [-8, -14, 1.4], [8, 14, 1.4],
        [-20, -12, 1.8], [20, 12, 1.8], [-20, 12, 1.6], [20, -12, 1.6], [-31, 0, 2], [31, 0, 2], [0, -31, 2], [0, 31, 2],
        [-15, -31.5, 1.6], [15, 31.5, 1.6], [-31.5, 15, 1.6], [31.5, -15, 1.6]]) box(x, 0, z, s, s, s, C.crate);
      box(-12, 2, 10, 1.1, 1.1, 1.1, C.crate); box(12, 2, -10, 1.1, 1.1, 1.1, C.crate);
    },
  },

  // ------------------------------------------------------------ Dustline (desert town)
  {
    id: 'dustline', name: 'Dustline', blurb: 'Desert market town. Houses, rooftops, a long main street.',
    bounds: [-44, 44, -34, 34], surface: 'sand',
    sky: [0x3f7fd0, 0xf2d6a2, 0xf7e3b8], fog: [0xf0dcb4, 60, 170], sun: [0xfff0d0, 2.8, [40, 60, -20]], hemi: [0xfff2dc, 0x9a7a5a, 1.4], sunDisc: 0xfffbe8,
    spawns: [[-40, 0], [40, 0], [-40, -26], [40, 26], [-22, 0], [22, 0], [0, -28], [0, 28], [-22, -28], [22, 28], [-8, 28], [8, -28]],
    build() {
      const sand = 0xe2c08d, wallC = 0xc9a06b, houses = [0xe8c9a0, 0xd9b48a, 0xf0d8b8, 0xcfa57a, 0xe6bf94], roof = 0xb98d62;
      perimeter(44, 34, 8, wallC, 'block', sand, 'sand');
      const H = (cx, cz, w, d, h, i, doors, windows, roofAccess = true) =>
        building(cx, cz, w, d, h, { color: houses[i % houses.length], kind: 'block', roofColor: roof, doors, windows, roofAccess, floorColor: 0xb07a52, floorKind: 'tile' });
      // north row
      H(-32, -14, 12, 12, 3.6, 0, [['s', 0], ['e', 3]], [['w', 0], ['n', 2], ['s', -3.5]]);
      H(-14, -16, 10, 14, 4.2, 1, [['s', -2], ['w', 4]], [['e', -3], ['e', 3], ['s', 2.5]]);
      H(14, -16, 10, 14, 3.6, 2, [['s', 2], ['e', -4]], [['w', -3], ['s', -2.5], ['w', 3]]);
      H(32, -14, 12, 12, 4.2, 3, [['s', 0], ['w', 3]], [['n', 2], ['e', 0], ['s', 3.5]]);
      // south row
      H(-30, 16, 14, 12, 3.6, 4, [['n', -3], ['e', 2]], [['w', 0], ['n', 3], ['s', 0]]);
      H(6, 18, 16, 10, 3.6, 2, [['n', -4], ['n', 4]], [['s', 0], ['w', 0], ['e', 0], ['n', 0]]);
      H(30, 16, 12, 12, 4.2, 0, [['n', 2], ['w', 4]], [['n', -3], ['e', 2], ['s', 0]]);
      // market stalls (north centre)
      const awn = [0xd2553f, 0x3f8fd2, 0xe0b23a, 0x4aa86a];
      [[-3.5, -14], [3.5, -14], [-3.5, -22], [3.5, -22]].forEach(([x, z], i) => {
        for (const [px, pz] of [[-1.4, -1.1], [1.4, -1.1], [-1.4, 1.1], [1.4, 1.1]]) box(x + px, 0, z + pz, 0.18, 2.6, 0.18, 0x7a5a3a, 'plank');
        box(x, 2.6, z, 3.4, 0.12, 2.8, awn[i], 'plank');
        box(x, 0, z + 0.6, 2.8, 1.0, 0.8, 0x9a6e44, 'plank');
      });
      // water tower (south west)
      for (const [px, pz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) box(-12 + px, 0, 18 + pz, 0.35, 6, 0.35, 0x6a4a2e, 'plank');
      decor(new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 3.2, 16), flatMat(0x8a6a4a)), -12, 7.6, 18);
      box(-12, 6, 18, 4.2, 0.2, 4.2, 0x6a4a2e, 'plank');
      box(-14.5, 0, 14, 4, 1.2, 0.6, wallC, 'block'); box(-9.5, 0, 22, 4, 1.2, 0.6, wallC, 'block');
      // street: fountain, arches, carts, cover
      box(0, 0, 1, 5, 0.8, 5, 0xd8c3a0, 'block'); box(0, 0.8, 1, 1.2, 1.6, 1.2, 0xc9a06b, 'block');
      decor(new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.05, 4.2), new THREE.MeshLambertMaterial({ color: 0x4ab0d8 })), 0, 0.78, 1);
      for (const ax of [-22, 22]) {
        box(ax, 0, -6.5, 1.2, 5, 1.2, wallC, 'block'); box(ax, 0, 8.5, 1.2, 5, 1.2, wallC, 'block');
        box(ax, 5, 1, 1.2, 1, 16.2, wallC, 'block');
      }
      for (const [x, z, w, d] of [[-14, 2, 2.6, 1.4], [14, -1, 2.6, 1.4], [-34, 3, 1.4, 2.6], [34, -2, 1.4, 2.6]]) {
        box(x, 0.4, z, w, 0.9, d, 0x9a6e44, 'plank');
        decor(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.15, 12), flatMat(0x3a2a1a)), x - w / 2 + 0.3, 0.4, z).rotation.x = Math.PI / 2;
        box(x, 0, z, w * 0.8, 0.4, d * 0.8, 0x6a4a2e, 'plank');
      }
      for (const [x, z] of [[-8, -4], [8, 5], [-27, 5], [27, -5], [-40, -10], [40, 10]]) box(x, 0, z, 3, 1.25, 0.6, wallC, 'block');
      for (const [x, z, s] of [[-6, 6], [6, -5], [-38, 6], [38, -6], [-20, -26], [20, 26], [-2, -29], [2, 29], [-24, 25], [24, -24]].map(a => [...a, 1.3]))
        box(x, 0, z, s, s, s, 0xa87a4a, 'plank');
      for (const [x, z, c] of [[-9, 7, 0x3f6fb0], [9, -6, 0xb04a3f], [-36, -6, 0x3f8f5a], [36, 6, 0x3f6fb0], [-18, -6.5, 0xb04a3f], [18, 8, 0x3f8f5a]]) barrel(x, z, c);
      for (const [x, z] of [[-26, -6], [26, 8], [-6, -7], [6, 9], [-40, 30], [40, -30], [-18, 28], [18, -28]]) palm(x, z, 5.5 + Math.random());
    },
  },

  // ------------------------------------------------------------ Frostworks (snowy industrial yard)
  {
    id: 'frostworks', name: 'Frostworks', blurb: 'Snowy freight yard. Warehouse catwalks, container stacks.',
    bounds: [-40, 40, -40, 40], surface: 'snow', snow: true,
    sky: [0x5f7fb0, 0xcfdcea, 0xe6eef6], fog: [0xd2deea, 30, 120], sun: [0xf4f8ff, 2.0, [-30, 45, 30]], hemi: [0xe4f0ff, 0x7a8aa4, 1.6], sunDisc: 0xffffff,
    spawns: [[-36, -36], [36, -36], [-36, 36], [36, 36], [0, 0], [-36, 0], [36, 0], [0, 38], [0, -36], [-24, -30], [24, 38], [-8, 2]],
    build() {
      const snow = 0xeef3f9, conc = 0x8a96a8, steel = 0x6f8fb0;
      perimeter(40, 40, 7, conc, 'concrete', snow, 'snow');
      // warehouse
      building(0, -14, 26, 16, 7, {
        color: steel, kind: 'metal', roofColor: 0x5a6e88, roofKind: 'metal', parapet: false, floorColor: 0x7a7f88, floorKind: 'concrete',
        doors: [['s', 0, 4.4, 4], ['n', -8, 1.8, 2.6], ['e', 3, 1.8, 2.6], ['w', -3, 1.8, 2.6]],
        windows: [['n', -3, 3, 4.4, 5.6], ['n', 5, 3, 4.4, 5.6], ['s', -8, 3, 4.4, 5.6], ['s', 8, 3, 4.4, 5.6]],
      });
      box(0, 3.4, -20.6, 25.2, 0.2, 2, 0x4a4f5a, 'metal'); // catwalk along the north wall
      for (const x of [-11.4, 11.4]) {
        const n = 8, rise = 3.6 / n, run = 0.7;
        for (let i = 0; i < n; i++) box(x, 0, -19.6 + (i + 0.5) * run, 1.6, rise * (n - i), run, 0x50555f, 'metal');
      }
      for (const x of [-6, 6]) box(x, 3.6, -19.7, 3, 1.0, 0.15, 0x4a4f5a, 'metal'); // rail cover
      for (const [x, z, s] of [[-6, -12, 1.6], [6, -12, 1.6], [-2, -16, 1.4], [3, -9, 1.4], [-9, -9, 1.6], [9, -15, 1.6]]) box(x, 0, z, s, s, s, 0x9a7a52, 'plank');
      box(-6, 1.6, -12, 1.1, 1.1, 1.1, 0x9a7a52, 'plank');
      // container yard
      const cc = [0xc0452f, 0x2f6fb0, 0x3f9a5a, 0xd09a2f, 0x7a4fb0, 0x2f9aa0];
      container(-28, 10, true, cc[0]); container(-12, 10, true, cc[1], 'both'); container(12, 10, true, cc[2]);
      container(28, 10, true, cc[3]); container(28, 10, true, cc[4], 'none', 2.6);
      container(-20, 20, true, cc[5]); container(-20, 20, true, cc[0], 'none', 2.6); container(0, 20, true, cc[3], 'both'); container(20, 20, true, cc[1]);
      container(-28, 30, true, cc[2]); container(-6, 30, true, cc[4]); container(14, 30, true, cc[5], 'both'); container(30, 30, true, cc[0]);
      { const n = 11, rise = 5.2 / n, run = 0.65; for (let i = 0; i < n; i++) box(33, 0, 11.25 + (i + 0.5) * run, 1.8, rise * (n - i), run, 0x50555f, 'metal'); }
      { const n = 11, rise = 5.2 / n, run = 0.65; for (let i = 0; i < n; i++) box(-15, 0, 18.75 - (i + 0.5) * run, 1.8, rise * (n - i), run, 0x50555f, 'metal'); }
      // north yard: pipes, guard hut, snow banks
      pipe(-38, -30, 38, -30, 2.5, 0.45, 0x8a5a3a);
      for (let x = -30; x <= 30; x += 12) box(x, 0, -30, 0.3, 2.1, 0.3, 0x4a4f5a, 'metal');
      pipe(-38, -27.6, 10, -27.6, 2.8, 0.35, 0x5a7a8a);
      for (let x = -34; x <= 6; x += 8) box(x, 0, -27.6, 0.3, 2.5, 0.3, 0x4a4f5a, 'metal');
      building(28, -33, 7, 6, 3, { color: 0xb8c4d4, kind: 'concrete', doors: [['w', 0]], windows: [['n', 0], ['s', 0]], roofColor: 0x7a8696 });
      for (const [x, z, w, d] of [[-20, -36, 4, 2], [16, -36, 5, 2], [-30, -24, 3, 2]]) box(x, 0, z, w, 0.9, d, 0xffffff, 'snow');
      // west tanks, east office
      tank(-31, -12, 2.6, 6, 0xd8dee8); tank(-31, -2, 2.6, 6, 0xd8dee8);
      box(-24, 0, -7, 0.6, 1.3, 6, conc, 'concrete');
      building(28, -12, 10, 10, 3.6, { color: 0x9aa8bc, kind: 'concrete', roofColor: 0x6a7686, roofAccess: true, floorColor: 0x5a6070,
        doors: [['w', 3.5], ['s', 2]], windows: [['n', 0], ['e', 0], ['s', -2.5]] });
      for (const [x, z, s] of [[-36, 12, 1.5], [36, 20, 1.5], [-6, 2, 1.5], [10, 3, 1.4], [-34, 36, 1.6], [22, 37, 1.6]]) box(x, 0, z, s, s, s, 0x9a7a52, 'plank');
      for (const [x, z, c] of [[-18, 2, 0xd0452f], [18, -2, 0x2f6fb0], [-37, 22, 0xd09a2f], [37, -22, 0x3f9a5a]]) barrel(x, z, c);
      for (const [x, z] of [[-14, -3], [14, -3], [-36, -20], [36, -26], [0, 36]]) lamp(x, z, 5, 0xffe9b8);
    },
  },
];

