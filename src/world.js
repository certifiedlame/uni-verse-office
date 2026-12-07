// The Uni_Verse studio: Lijnbaansgracht 297h (lounge / kitchen / meeting room)
// plus the workfloor next door, the courtyard out back and the canal out front.
// Units are metres. Facade line is z = 0, the building runs into -z, street is +z.
import * as THREE from 'three';
import { Kit, mat, basic, glow } from './kit.js';
import { createTicker } from './ticker.js';
import { textTexture, rr, rnd, pick } from './textures.js';

export const H = 3.6;          // ground floor ceiling
const FLOOR = 3.1;             // upper floor height
const WALL_T = 0.3;

export const ZONES = [
  { name: 'LIJNBAANSGRACHT', minX: -40, maxX: 40, minZ: 0, maxZ: 40 },
  { name: 'THE LOUNGE', minX: 0, maxX: 7, minZ: -7.6, maxZ: 0 },
  { name: 'THE KITCHEN', minX: 0, maxX: 7, minZ: -14.2, maxZ: -7.6 },
  { name: 'DINING TABLE', minX: 0, maxX: 7, minZ: -19.5, maxZ: -14.2 },
  { name: 'MEETING ROOM', minX: 0, maxX: 7, minZ: -25, maxZ: -19.5 },
  { name: 'THE WORKFLOOR', minX: -6.5, maxX: 0, minZ: -22.3, maxZ: 0 },
  { name: 'THE COURTYARD', minX: 0, maxX: 7.3, minZ: -34, maxZ: -25 },
  { name: 'TOILET', minX: -8.4, maxX: -6.45, minZ: -7.2, maxZ: -4.6 },
  { name: 'TOILET', minX: 6.95, maxX: 8.9, minZ: -7.4, maxZ: -4.8 },
];

// rooms with walls around them: the one you're in stays lit, the others dim (Pokemon-style)
export const ROOMS = [
  { name: 'hall297', minX: 0.15, maxX: 6.7, minZ: -19.5, maxZ: -0.45 },
  { name: 'meeting', minX: 0.15, maxX: 6.7, minZ: -25.0, maxZ: -19.5 },
  { name: 'workfloor', minX: -6.2, maxX: -0.15, minZ: -22.0, maxZ: -0.45 },
  { name: 'wcL', minX: -8.2, maxX: -6.5, minZ: -7.1, maxZ: -4.7 },   // toilets: inner walls (they black out, see main.js)
  { name: 'wcR', minX: 7.0, maxX: 8.7, minZ: -7.3, maxZ: -4.9 },
];

export function buildWorld(scene, T) {
  const k = new Kit(scene);
  const M = (name, o) => mat(T[name], o);
  const C = (hex) => mat(null, { color: hex });

  k.blobMat = new THREE.MeshBasicMaterial({ map: T.blob, transparent: true, depthWrite: false });
  k.capMat = M('darkCap');
  const glass = new THREE.MeshLambertMaterial({ color: 0x9fc1cc, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
  const glowMat = new THREE.MeshBasicMaterial({ map: T.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  k.sunPatches = [];
  k.streetLights = [];
  // invisible, depth-only shadow casters (roofs, and copies of walls that get cut away)
  k.casterMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  k.casters = [];
  const caster = (x, y, z, w, h, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), k.casterMat); m.position.set(x + w / 2, y + h / 2, z + d / 2); m.userData.caster = true; m.castShadow = true; k.add(m); k.casters.push(m); };
  // lit windows at night: shared material, opacity driven by the clock
  k.litWin = new THREE.MeshBasicMaterial({ color: 0xffc878, transparent: true, opacity: 0, depthWrite: false });
  const aoMat = new THREE.MeshBasicMaterial({ map: T.ao, transparent: true, depthWrite: false, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -2 });
  // soft shadow strip on the floor along the foot of a wall; side = which side the wall is on
  const aoStrip = (x0, z0, x1, z1, side, wdt = 0.55) => {
    const alongZ = side === 'l' || side === 'r';
    const len = alongZ ? z1 - z0 : x1 - x0;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(wdt, len), aoMat);
    m.rotation.order = 'YXZ';
    m.rotation.x = -Math.PI / 2;
    m.rotation.y = { l: 0, r: Math.PI, b: -Math.PI / 2, f: Math.PI / 2 }[side];
    const cx = alongZ ? (side === 'l' ? x0 + wdt / 2 : x0 - wdt / 2) : (x0 + x1) / 2;
    const cz = alongZ ? (z0 + z1) / 2 : (side === 'b' ? z0 + wdt / 2 : z0 - wdt / 2);
    m.position.set(cx, 0.016, cz); m.renderOrder = 1; k.add(m);
  };
  k.glows = [];
  const black = C(0x1c1f1f), steel = C(0x202322), chrome = C(0xb8bcc0), white = M('whitePaint'), cream = M('creamPaint');

  // helper: build inside a rotated group
  const group = (x, z, rot, fn, y = 0) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot;
    const prev = k.parent; k.parent = g; fn(); k.parent = prev; k.add(g); return g;
  };
  // rotated collider helper (approximate with AABB of rotated footprint)
  const collideRot = (x, z, w, d, rot) => {
    const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot));
    const W = w * c + d * s, D = w * s + d * c;
    k.collide(x - W / 2, z - D / 2, W, D);
  };

  // ============================================================ STREET & CANAL
  k.outside = true; // everything until 296/297 is the street: blacked out when you're indoors
  k.floorQuad(-40, 0, 80, 4.2, M('sidewalk'), 0, 1);   // pavement: red-brown, the road is a touch sandier
  k.box(-40, 0, 4.2, 80, 0.06, 0.25, M('kerb'), { tile: 0.5 });
  k.floorQuad(-40, 4.45, 80, 1.6, M('bikelane'), 0.0, 1);       // red bike lane
  k.floorQuad(-40, 6.05, 80, 3.0, M('pavers'), 0.0, 1);         // brick street
  k.floorQuad(-40, 9.05, 80, 1.8, M('quay'), 0.0, 0.8);          // quay strip with trees
  k.box(-40, -1.2, 10.85, 80, 1.22, 0.3, M('bluestone'));           // quay edge stone
  // canal
  const water = k.floorQuad(-40, 11.15, 80, 15, M('water'), -0.75, 2);
  k.animated.push((t) => { water.material.map.offset.set(t * 0.02, t * 0.035); });
  k.box(-40, -1.6, 11.15, 80, 0.7, 15, C(0x2e2a1e));  // canal bed under the murky water (top well below the surface: no z-fighting)
  k.box(-40, -1.2, 26.15, 80, 1.22, 0.3, M('bluestone'));
  k.floorQuad(-40, 26.45, 80, 4.2, M('pavers'), 0, 1);
  k.collide(-40, 10.85, 80, 30);
  k.collide(-41, -40, 1, 80); k.collide(40, -40, 1, 80);
  k.talk(0, 10.6, 1.4, 'canal', ['The Lijnbaansgracht.', 'Bikes, ducks and the odd houseboat.', 'Do NOT drop your headset in there.']);

  // trees along the quay: solid, they may cover Dominic (only walls cut away for the camera)
  const tree = (x, z, h = 7.5, id) => {
    k.cyl(x, 0, z, id === 'uv' ? 0.2 : 0.14, id === 'uv' ? 0.27 : 0.2, h * 0.55, M('bark'), 6, { collide: true, shadow: true });
    const blobs = [[0, h * 0.62, 0, 1.9], [0.9, h * 0.72, 0.3, 1.4], [-0.8, h * 0.78, -0.2, 1.5], [0.2, h * 0.92, -0.4, 1.3], [-0.3, h * 0.55, 0.6, 1.2]];
    for (const [dx, y, dz, r] of blobs) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), M(rnd() < 0.5 ? 'leaves' : 'leavesLight', { flatShading: true }));
      m.position.set(x + dx, y, z + dz); m.rotation.set(rnd() * 3, rnd() * 3, 0); m.scale.y = 0.8;
      k.add(m);
    }
  };
  [-28, -17, -7.5, 14.5, 20, 30].forEach((x, i) => tree(x, 9.9, rr(7, 8.5), i));
  // the big plane tree right in front of 297, in its square bluestone-edged sand pit: the smoking spot
  {
    const x0 = 2.85, z0 = 9.2, w = 1.5, d = 1.4, stone = M('bluestone');
    k.box(x0, 0, z0, w, 0.14, 0.1, stone); k.box(x0, 0, z0 + d - 0.1, w, 0.14, 0.1, stone);
    k.box(x0, 0, z0 + 0.1, 0.1, 0.14, d - 0.2, stone); k.box(x0 + w - 0.1, 0, z0 + 0.1, 0.1, 0.14, d - 0.2, stone);
    k.floorQuad(x0 + 0.1, z0 + 0.1, w - 0.2, d - 0.2, M('sand'), 0.09, 0.6);
    k.collide(x0, z0, w, d);
    tree(3.6, 9.95, 8.6, 'uv');
    // the smoking tray: a dented tin tray on the front corner of the kerb, full of Geri's butts
    const tray = C(0x4a4d50), tx = 4.12, tz = 9.3;
    k.cbox(tx, 0.14, tz, 0.26, 0.015, 0.22, tray);
    k.cbox(tx, 0.155, tz - 0.105, 0.26, 0.03, 0.012, tray); k.cbox(tx, 0.155, tz + 0.105, 0.26, 0.03, 0.012, tray);
    k.cbox(tx - 0.125, 0.155, tz, 0.012, 0.03, 0.22, tray); k.cbox(tx + 0.125, 0.155, tz, 0.012, 0.03, 0.22, tray);
    k.cbox(tx, 0.156, tz, 0.22, 0.004, 0.18, C(0x8a8580));                       // ash
    const butt = C(0xece6da), filt = C(0xd08a4a);
    [[-0.07, -0.04, 0.4], [0.02, 0.05, -0.9], [0.08, -0.03, 1.6], [-0.03, 0.02, 2.4], [0.06, 0.06, 0.1], [-0.08, 0.05, -0.3]].forEach(([dx, dz, r]) => {
      const g = new THREE.Group(); g.position.set(tx + dx, 0.168, tz + dz); g.rotation.y = r; k.add(g);
      const prev = k.parent; k.parent = g; k.cbox(0.012, 0, 0, 0.035, 0.012, 0.012, butt); k.cbox(-0.012, 0, 0, 0.018, 0.013, 0.013, filt); k.parent = prev;
    });
    k.talk(tx, tz - 0.25, 0.9, 'ashtray', []);
  }
  // low black railing along the canal edge
  for (let x = -39; x <= 39; x += 2.6) k.cbox(x, 0, 10.72, 0.05, 0.5, 0.05, C(0x1d1f1f));
  k.cbox(0, 0.48, 10.72, 78, 0.05, 0.05, C(0x1d1f1f));
  // cars parked along the quay
  const car = (x, z, col) => group(x, z, 0, () => {
    const body = C(col), glassC = C(0x252b30), tyre = C(0x161616), hub = C(0xa8acb0);
    k.cbox(0, 0.28, 0, 4.2, 0.62, 1.74, body);
    k.cbox(-0.2, 0.9, 0, 2.3, 0.5, 1.56, glassC);
    k.cbox(-0.2, 1.38, 0, 2.1, 0.06, 1.5, body);
    for (const px of [-1.3, 0.9]) k.cbox(px, 0.9, 0, 0.08, 0.5, 1.58, body);
    for (const sx of [-2.08, 2.08]) k.cbox(sx, 0.55, 0, 0.06, 0.14, 1.5, C(sx < 0 ? 0xb03028 : 0xe8e4d8));   // tail / head lights
    for (const wx of [-1.35, 1.35]) for (const wz of [-0.82, 0.82]) {
      const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.2, 10), tyre); wh.rotation.x = Math.PI / 2; wh.position.set(wx, 0.32, wz); k.add(wh);
      k.cbox(wx, 0.2, wz * 1.13, 0.24, 0.24, 0.02, hub);
    }
  });
  [[-3.8, 8.1, 0xb8b2a6], [9.6, 8.1, 0xe9e9e6], [14.6, 8.1, 0x55585c], [-13.5, 8.1, 0x2a3646]].forEach(([x, z, c]) => { car(x, z, c); k.collide(x - 2.1, z - 0.87, 4.2, 1.74); });
  [-22, -11, 0, 11, 22].forEach((x, i) => tree(x, 28.3, rr(7, 8.5), 'far' + i));

  // street lanterns (Amsterdam style: dark post, lantern head)
  const lantern = (x, z) => {
    k.cyl(x, 0, z, 0.05, 0.08, 3.6, C(0x22302c), 6, { collide: true });
    k.cbox(x, 3.6, z, 0.34, 0.5, 0.34, C(0x22302c));
    k.cbox(x, 3.68, z, 0.26, 0.34, 0.26, mat(null, { color: 0xffe3a8, emissive: 0x7a5a20 }));
    k.cbox(x, 4.1, z, 0.42, 0.06, 0.42, C(0x22302c));
    const p = new THREE.PointLight(0xffc27a, 0, 11, 1.4); p.position.set(x, 3.3, z - 0.6); k.add(p); k.streetLights.push(p);
  };
  [-23, 2.3, 21].forEach((x) => lantern(x, 10.2));
  // brown "Amsterdammertje" bollards along the kerb
  for (let x = -38; x < 38; x += 1.6) {
    k.cyl(x, 0, 4.2, 0.07, 0.085, 0.85, C(0x5a2a22), 6, { collide: true });
    k.cyl(x, 0.85, 4.2, 0.03, 0.07, 0.12, C(0x5a2a22), 6);
  }
  // bikes, of course
  const bike = (x, z, rot, col) => group(x, z, rot, () => {
    const frame = C(col), tyre = C(0x1a1a1a);
    for (const dx of [-0.52, 0.52]) {
      const wh = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.035, 4, 10), tyre);
      wh.position.set(dx, 0.36, 0); k.add(wh);
    }
    k.cbox(0, 0.55, 0, 1.0, 0.05, 0.05, frame);
    const tube = k.cbox(-0.15, 0.4, 0, 0.05, 0.55, 0.05, frame); tube.rotation.z = 0.35;
    k.cbox(0.42, 0.45, 0, 0.05, 0.6, 0.05, frame);
    k.cbox(-0.25, 0.92, 0, 0.26, 0.06, 0.12, C(0x2a2522)); // saddle
    k.cbox(0.45, 1.02, 0, 0.06, 0.04, 0.5, frame);         // handlebar
    k.cbox(-0.55, 0.72, 0, 0.36, 0.04, 0.22, C(0x333333)); // rack
  });
  [[-20, 2.8, 0.15, 0x2f4a6b], [-19.2, 2.9, -0.1, 0x1d1d1d], [-12, 3.3, 0.05, 0x7a2b2b], [9.8, 3.0, -0.2, 0x3a5d3a], [10.6, 3.2, 0.1, 0xdedad2], [17, 2.9, 0, 0x1d1d1d],
   [-8.6, 9.6, 1.3, 0x1d1d1d], [5.0, 9.75, 0.12, 0xb0302c]].forEach(([x, z, r, c]) => { bike(x, z, r, c); collideRot(x, z, 1.2, 0.4, r); });
  k.talk(-19.6, 2.85, 1.3, 'bike', ['A classic Dutch omafiets.', 'The lock is just looped around itself. Bold.']);
  k.talk(10.2, 3.1, 1.3, 'bike', ['Two bikes chained together.', 'Nobody remembers whose they are.']);
  // planters / steps against the facades (from the street view)
  const planter = (x, z, w) => { k.box(x, 0, z, w, 0.45, 0.5, C(0x2b2b2b), { collide: true }); for (let i = 0; i < w / 0.4; i++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(rr(0.2, 0.32), 0), M('leavesLight', { flatShading: true })); m.position.set(x + 0.2 + i * 0.4, 0.6, z + 0.25); k.add(m); } };
  planter(-16.5, 0.05, 1.6); planter(-9.6, 0.05, 1.2); planter(8.4, 0.05, 0.9);
  // a moored sloop
  group(-6, 12.6, 0, () => {
    k.cbox(0, -0.9, 0, 5.2, 0.55, 1.7, M('oak')); k.cbox(0, -0.38, 0, 5.3, 0.08, 1.8, C(0xe6e1d6));
    k.cbox(2.3, -0.6, 0, 0.6, 0.2, 1.3, M('oak')); k.cbox(-1.0, -0.36, 0, 2.2, 0.1, 1.2, C(0x8b3a3a));
  });
  group(13, 13.2, 0.04, () => { k.cbox(0, -0.95, 0, 4.2, 0.5, 1.5, C(0x2c3d4f)); k.cbox(0, -0.44, 0, 4.3, 0.06, 1.6, C(0xd9d4c8)); k.cbox(-1.4, -0.38, 0, 0.6, 0.5, 0.6, C(0x2c3d4f)); });

  // ============================================================ FACADES
  // generic canal-house facade with brick upper floors and a simple top
  const facade = (x0, x1, o) => {
    const w = x1 - x0, cx = (x0 + x1) / 2, top = 3.9 + o.floors * FLOOR;
    const grp = o.group || 'front';
    k.wall(x0, -0.3, w, 0.3, top - 3.9, M(o.brick), grp, { y0: 3.9, tile: 1, collide: false });
    // upper windows
    for (let f = 0; f < o.floors; f++) {
      const y = 3.9 + f * FLOOR + 0.55, wh = FLOOR - 0.9;
      const n = o.cols || 3;
      for (let i = 0; i < n; i++) {
        const wx = x0 + w * (i + 0.5) / n;
        const q = k.wallQuad(wx, y + wh / 2, 0.012, o.ww || 1.25, wh, M(o.win || 'winWhite6'));
        k.cut(grp, q);
        if (rnd() < 0.45) { const lw = k.wallQuad(wx, y + wh / 2, 0.02, (o.ww || 1.25) - 0.14, wh - 0.16, k.litWin); k.cut(grp, lw); }
        const sill = k.cbox(wx, y - 0.1, 0.05, (o.ww || 1.25) + 0.16, 0.1, 0.12, white); k.cut(grp, sill);
        if (o.arch) { const a = k.cbox(wx, y + wh, 0.03, (o.ww || 1.25) + 0.2, 0.22, 0.08, M('brickOrange')); k.cut(grp, a); }
      }
    }
    // cornice + gable
    const cor = k.cbox(cx, top - 0.35, 0.05, w, 0.35, 0.25, o.corniceMat || white); k.cut(grp, cor);
    if (o.gable) {
      const g1 = k.cbox(cx, top, -0.15, w * 0.62, 1.6, 0.3, M(o.brick), { tile: 1 }); k.cut(grp, g1);
      const g2 = k.cbox(cx, top + 1.6, -0.15, w * 0.38, 1.0, 0.3, M(o.brick)); k.cut(grp, g2);
      const g3 = k.cbox(cx, top + 2.6, -0.1, w * 0.46, 0.2, 0.35, white); k.cut(grp, g3);
      const orn1 = k.cbox(cx - w * 0.36, top, -0.04, w * 0.12, 0.9, 0.2, white); k.cut(grp, orn1);
      const orn2 = k.cbox(cx + w * 0.36, top, -0.04, w * 0.12, 0.9, 0.2, white); k.cut(grp, orn2);
      const win = k.wallQuad(cx, top + 0.85, 0.02, 0.7, 0.9, M(o.win || 'winWhite4')); k.cut(grp, win);
    }
    // hoist beam
    const hb = k.cbox(cx, top - 0.7, 0.4, 0.14, 0.14, 0.9, M('darkWood')); k.cut(grp, hb);
    // roof volume behind (for the chase camera looking up)
    const roof = k.box(x0, top, -9, w, 2.4, 8.7, M('roof')); k.cut(grp, roof);
    roof.rotation.x = 0; // simple flat-ish roof block
    return top;
  };
  // neighbour ground floors: closed shopfronts / doors, and a solid block behind (cutaway cap on top)
  const solid = (x0, x1, z0, z1, hole) => {
    const b = (a, b2, c, d) => { if (b2 - a > 0.01 && d - c > 0.01) k.box(a, 0, c, b2 - a, H + 0.05, d - c, k.capMat, { collide: true }); };
    if (!hole) return b(x0, x1, z0, z1);
    b(x0, x1, z0, hole.z0); b(x0, x1, hole.z1, z1); b(x0, hole.x0, hole.z0, hole.z1); b(hole.x1, x1, hole.z0, hole.z1);
  };
  const neighbour = (x0, x1, o) => {
    const w = x1 - x0;
    k.wall(x0, -0.3, w, 0.3, 3.9, M(o.base || 'brickDark'), 'front', { tile: 1 });
    solid(x0, x1, -25, -0.3, o.carve); // closed volume
    const n = Math.max(1, Math.round(w / 2.2));
    for (let i = 0; i < n; i++) {
      const wx = x0 + w * (i + 0.5) / n;
      const isDoor = i === (o.doorAt ?? 0);
      const q = isDoor ? k.wallQuad(wx, 1.4, 0.012, 1.0, 2.6, M('blackDoor')) : k.wallQuad(wx, 1.9, 0.012, 1.4, 2.6, M(o.gwin || 'winWhite4'));
      k.cut('front', q);
      if (isDoor && o.steps) { k.box(wx - 0.7, 0, 0, 1.4, 0.18, 0.5, M('bluestone'), { collide: true }); k.box(wx - 0.6, 0.18, 0, 1.2, 0.18, 0.28, M('bluestone')); }
    }
    facade(x0, x1, o);
  };

  neighbour(-25, -18.5, { brick: 'brickRed', floors: 3, gable: true, win: 'winWhite6', doorAt: 1, steps: true });
  neighbour(-18.5, -13, { brick: 'brickDark', base: 'brickDark', floors: 3, gable: true, cols: 2, win: 'winWhite6', steps: true });
  neighbour(-13, -9.2, { brick: 'brickPlum', base: 'brickPlum', floors: 3, gable: true, cols: 2, steps: true, doorAt: 0 });
  neighbour(-9.2, -6.5, { brick: 'brickDark', base: 'brickDark', floors: 3, gable: true, cols: 1, ww: 1.1, steps: true, carve: { x0: -8.34, x1: -6.5, z0: -7.24, z1: -4.56 } });
  neighbour(13.5, 19.5, { brick: 'brickBrown', base: 'brickBrown', floors: 3, cols: 3, win: 'winWhite4', doorAt: 2 });
  neighbour(19.5, 26, { brick: 'brickRed', floors: 3, gable: true, cols: 3, doorAt: 0, steps: true });
  neighbour(26, 40, { brick: 'brickPlum', floors: 3, cols: 5 });
  neighbour(-40, -25, { brick: 'brickBrown', floors: 3, cols: 6 });

  // --- 298 (right of us): white ground floor, large white-framed windows above
  {
    const x0 = 7, x1 = 13.5, w = x1 - x0;
    k.wall(x0, -0.3, w, 0.3, 3.9, white, 'front');
    solid(x0, x1, -25, -0.3, { x0: 7.0, x1: 8.84, z0: -7.44, z1: -4.76 });
    k.cut('front', k.wallQuad(8.3, 1.35, 0.012, 1.0, 2.5, M('blackDoor')));
    k.cut('front', k.wallQuad(8.3, 2.85, 0.012, 1.0, 0.5, M('winWhite4')));
    k.cut('front', k.wallQuad(11.3, 1.8, 0.012, 3.4, 2.9, M('winBlack')));
    k.cut('front', k.wallQuad(8.3, 3.2, 0.03, 0.4, 0.2, mat(textTexture('298', { w: 16, h: 8, bg: '#f2efe8', fg: '#1d1d1f', font: 'bold 7px monospace' }))));
    facade(x0, x1, { brick: 'brickRed', floors: 3, cols: 2, ww: 2.2, win: 'winWhite4' });
    k.talk(8.3, 0.6, 1.0, '298', ['No. 298. The neighbours.', 'Their door has a cool sun-wheel window.']);
  }

  k.outside = false;
  // --- 296: grey bluestone ground floor, ornate double doors (the workfloor's street side)
  {
    const x0 = -6.5, x1 = 0;
    // stone front with openings: windows x -6.2..-4.6 and -1.9..-0.3, door -3.9..-2.5
    const fw = (a, b, y0 = 0, h = 3.9) => k.wall(a, -0.3, b - a, 0.3, h, M('bluestone'), 'front', { y0, tile: 1, collide: y0 < 1 });
    fw(-6.5, -6.1); fw(-4.55, -4.0); fw(-2.4, -1.95); fw(-0.3, 0);
    fw(-6.1, -4.55, 0, 0.7); fw(-6.1, -4.55, 3.1, 0.8);
    fw(-1.95, -0.3, 0, 0.7); fw(-1.95, -0.3, 3.1, 0.8);
    fw(-4.0, -2.4, 2.9, 1.0);
    k.box(-4.0, 0, -0.3, 1.6, 2.9, 0.1, M('ornateDoor'), { collide: true, cut: 'front' });
    for (const [a, b] of [[-6.1, -4.55], [-1.95, -0.3]]) shopWindow(a, 0.7, b - a, 2.4, 2, 3, black, -0.15, 'front');
    k.cut('front', k.wallQuad(-1.1, 2.0, 0.02, 1.2, 0.7, mat(textTexture('MEGA', { w: 32, h: 16, bg: '#1f2423', fg: '#e8e4da', font: 'bold 9px monospace' }))));
    k.box(-6.4, 0, 0, 2.0, 0.22, 0.7, M('bluestone'), { collide: true });
    k.box(-6.1, 0.22, 0, 1.5, 0.22, 0.4, M('bluestone'));
    facade(x0, x1, { brick: 'brickOrange', floors: 3, cols: 3, win: 'winWhite4', arch: true, corniceMat: M('bluestone') });
    k.talk(-3.2, 0.4, 1.0, '296door', ['A heavy ornate door. Locked.', 'The way in is next door: No. 297.']);
    // pretty iron railing w/ graffiti planter on the far left like the photo
    k.box(-9.0, 0, 0, 2.3, 0.3, 1.0, M('bluestone'), { collide: true });
  }

  // --- 297: OUR PLACE. White shopfront, big window, open double doors, upstairs door.
  {
    const x0 = 0, x1 = 7;
    const fw = (a, b, y0 = 0, h = 3.9, m = white) => k.wall(a, -0.3, b - a, 0.3, h, m, 'front', { y0, tile: 0.5, collide: y0 < 1 });
    fw(0, 0.3); fw(2.45, 2.75, 0, 3.2); fw(4.45, 4.75, 0, 3.2); fw(5.75, 7.0);
    fw(0.3, 2.45, 0, 0.65);              // window plinth
    fw(0.3, 5.75, 3.2, 0.7);             // fascia band
    shopWindow(0.3, 0.65, 2.15, 1.95, 3, 4, black, -0.15, 'front');
    shopWindow(0.3, 2.65, 2.15, 0.55, 3, 1, black, -0.15, 'front');
    shopWindow(2.75, 2.65, 1.7, 0.55, 2, 1, black, -0.15, 'front');   // transom over double door
    shopWindow(4.75, 2.65, 1.0, 0.55, 1, 1, black, -0.15, 'front');
    // open double doors (glass, black frames), swung inwards
    for (const [hx, dir] of [[2.75, 1], [4.45, -1]]) group(hx, -0.3, dir * -1.25, () => {
      k.box(dir > 0 ? 0 : -0.85, 0, -0.05, 0.85, 2.6, 0.06, black);
      shopWindow(dir > 0 ? 0.08 : -0.77, 0.8, 0.69, 1.65, 2, 3, black, -0.02, null, 0.06);
    });
    // upstairs door (closed)
    k.box(4.75, 0, -0.25, 1.0, 2.65, 0.08, M('blackDoor'), { collide: true, cut: 'front' });
    k.cut('front', k.wallQuad(4.15, 3.0, 0.02, 0.34, 0.2, mat(textTexture('297', { w: 16, h: 8, bg: '#f2efe8', fg: '#1d1d1f', font: 'bold 7px monospace' }))));
    k.cut('front', k.wallQuad(3.6, 3.48, 0.02, 1.6, 0.35, mat(textTexture('UNI_VERSE', { w: 64, h: 12, bg: '#f2efe8', fg: '#1d1d1f', font: 'bold 9px monospace' }))));
    // lanterns either side of the door
    for (const lx of [2.6, 5.85]) {
      k.cbox(lx, 2.6, 0.18, 0.06, 0.06, 0.36, black);
      k.cbox(lx, 2.42, 0.36, 0.22, 0.42, 0.22, mat(null, { color: 0xfff0c8, emissive: 0x5a4520 }));
      k.cbox(lx, 2.84, 0.36, 0.28, 0.06, 0.28, black);
    }
    k.box(2.75, 0, 0, 1.7, 0.08, 0.35, M('bluestone'));
    k.box(4.75, 0, 0, 1.0, 0.18, 0.55, M('bluestone'));
    facade(x0, x1, { brick: 'brickBrown', floors: 3, cols: 3, win: 'winBlack' });
    k.talk(3.6, 0.6, 1.1, 'door297', ['LIJNBAANSGRACHT 297h', 'UNI_VERSE', '3D & immersive studio. Come on in!']);
    k.talk(5.25, 0.5, 0.7, 'upstairs', ['The door to the upstairs flats.', 'Not ours. Better not ring.']);
  }

  // ------------------------------------------------------------ shopfront window helper
  function shopWindow(x, y, w, h, cols, rows, frameMat, z, cutGroup, depth = 0.08) {
    const bar = 0.06;
    const parts = [];
    parts.push(k.box(x, y, z - depth / 2, w, bar, depth, frameMat));
    parts.push(k.box(x, y + h - bar, z - depth / 2, w, bar, depth, frameMat));
    parts.push(k.box(x, y, z - depth / 2, bar, h, depth, frameMat));
    parts.push(k.box(x + w - bar, y, z - depth / 2, bar, h, depth, frameMat));
    for (let c = 1; c < cols; c++) parts.push(k.box(x + (w * c) / cols - 0.02, y, z - depth / 2, 0.04, h, depth * 0.8, frameMat));
    for (let r = 1; r < rows; r++) parts.push(k.box(x, y + (h * r) / rows - 0.02, z - depth / 2, w, 0.04, depth * 0.8, frameMat));
    const g = k.wallQuad(x + w / 2, y + h / 2, z, w, h, glass);
    g.renderOrder = 2; parts.push(g);
    if (cutGroup) parts.forEach((p) => k.cut(cutGroup, p));
    return parts;
  }

  // ============================================================ INTERIOR SHELL
  const plaster = M('plaster');
  const floorConcrete = M('concrete');
  // floors
  k.floorQuad(0.15, -25, 6.55, 24.7, floorConcrete, 0.001, 2);
  k.floorQuad(-6.2, -22, 6.05, 21.7, floorConcrete, 0.001, 2);
  k.floorQuad(-5.7, -18.8, 5.0, 6.2, M('terrazzo'), 0.01, 1.5);   // the worn pink patch on the workfloor
  k.floorQuad(-6.2, -0.75, 6.05, 0.45, M('terrazzo'), 0.01, 1.5);
  // inner skin of the front walls (plaster), part of the 'front' cut group
  const inner = (a, b, y0, h) => k.wall(a, -0.45, b - a, 0.15, h, plaster, 'front', { y0, tile: 2, collide: y0 < 1 });
  inner(0.15, 0.3, 0, H); inner(2.45, 2.75, 0, 3.2); inner(4.45, 6.7, 0, H); inner(0.3, 2.45, 0, 0.65); inner(0.3, 4.45, 3.2, H - 3.2);
  inner(-6.2, -6.1, 0, H); inner(-4.55, -4.0, 0, H); inner(-2.4, -1.95, 0, H); inner(-0.3, -0.15, 0, H);
  inner(-6.1, -4.55, 0, 0.7); inner(-1.95, -0.3, 0, 0.7); inner(-6.1, -4.55, 3.1, 0.5); inner(-1.95, -0.3, 3.1, 0.5); inner(-4.0, -2.4, 2.9, 0.7);
  k.collide(-4.0, -0.45, 1.6, 0.2);
  k.floorQuad(2.75, -0.45, 1.7, 0.45, M('bluestone'), 0.006, 0.5);
  k.floorQuad(-60, -60, 120, 70.8, k.capMat, -0.02, 4).layers.set(1);

  // side walls + party wall, built as runs with full-height doorways (no lintel / no cap over doors)
  const doorLeaf = (hx, hz, rot, w, kind) => group(hx, hz, rot, () => {
    if (kind === 'steel') { k.box(0, 0, -0.025, w, 2.3, 0.05, steel); shopWindow(0.05, 0.05, w - 0.1, 2.2, 1, 2, steel, 0, null, 0.06); }
    else { k.box(0, 0, -0.025, w, 2.25, 0.05, white); k.wallQuad(w / 2, 1.12, 0.03, w - 0.1, 2.1, mat(T.panelDoorWhite)); k.cbox(w - 0.1, 1.0, 0.06, 0.03, 0.03, 0.1, chrome); }
  });
  const wallRun = (x, t, z0, z1, openings) => {
    let z = z0;
    const cuts = [...openings].sort((a, b) => a[0] - b[0]);
    for (const [a, b] of [...cuts, [z1, z1]]) {
      if (a - z > 0.01) { k.box(x, 0, z, t, H, a - z, plaster, { collide: true, tile: 2 }); k.box(x - 0.005, H, z, t + 0.01, 0.05, a - z, k.capMat); }
      if (b > a) { // doorway: oak frame posts, threshold, no lintel
        for (const zz of [a, b - 0.07]) k.box(x - 0.03, 0, zz, t + 0.06, 2.35, 0.07, M('oakFloorFrame'));
        k.floorQuad(x - 0.05, a, t + 0.1, b - a, M('bluestone'), 0.008, 0.5);
      }
      z = Math.max(z, b);
    }
  };
  // 297 right wall: toilet door; 296 left wall: toilet door; party wall: three doorways
  wallRun(6.7, 0.3, -25, -0.45, [[-6.55, -5.65]]);
  wallRun(-6.5, 0.3, -22, -0.45, [[-6.4, -5.5]]);
  wallRun(-0.15, 0.3, -25, -0.45, [[-17.4, -16.2], [-10.7, -9.5], [-5.05, -3.85]]);
  // the party-wall doorways are open passages: only the toilets (and the front entrance) have doors
  // toilet doors: closed, they swing open (out of the toilet) when someone walks up - see main.js
  const autoDoor = (hx, hz, closed, open, w, cz) => {
    const g = doorLeaf(hx, hz, closed, w);
    g.traverse((o) => (o.userData.dynamic = true));
    k.doors.push({ g, closed, open, x: hx, z: cz, t: 0 });
  };
  autoDoor(-6.2, -5.5, Math.PI / 2, 0.35, 0.88, -5.95);                 // left toilet (off the workfloor)
  autoDoor(6.7, -6.55, -Math.PI / 2, -Math.PI + 0.35, 0.88, -6.1);     // right toilet (off the 297 hall)
  // wall-base shadow strips
  aoStrip(0.15, -25, 0.15, -0.45, 'l'); aoStrip(6.7, -25, 6.7, -0.45, 'r');
  // the left outer wall of 296 steps 0.42 m into the room from z -10.75 to the front (leaving the toilet door clear)
  k.box(-6.2, 0, -10.75, 0.42, H, 4.3, plaster, { collide: true, tile: 2 });
  k.box(-6.2, 0, -5.45, 0.42, H, 5.0, plaster, { collide: true, tile: 2 });
  aoStrip(-6.2, -22, -6.2, -10.75, 'l'); aoStrip(-5.78, -10.75, -5.78, -6.45, 'l'); aoStrip(-5.78, -5.45, -5.78, -0.45, 'l'); aoStrip(-0.15, -22, -0.15, -0.45, 'r');
  aoStrip(0.15, -25, 6.7, -25, 'b'); aoStrip(-6.2, -22, -0.15, -22, 'b');
  aoStrip(0.15, -19.45, 6.7, -19.45, 'b', 0.35); aoStrip(0.15, -19.55, 6.7, -19.55, 'f', 0.35);
  // roofs: invisible shadow casters so the sun only gets in through the windows
  caster(-6.5, H + 0.02, -22.3, 6.35, 0.2, 22.0); caster(-0.15, H + 0.02, -25.3, 7.15, 0.2, 25.0);   // (the yard behind 296 is open sky)
  caster(-8.4, H + 0.02, -7.3, 1.9, 0.2, 2.8); caster(7.0, H + 0.02, -7.5, 1.9, 0.2, 2.8);

  // ---- the two toilets: small separate rooms, each with a tiny sink and mirror
  const toilet = (x0, x1, z0, z1, doorSide, id) => {
    const wc = M('wcWall');
    k.floorQuad(x0, z0, x1 - x0, z1 - z0, M('tiles'), 0.004, 0.5);
    k.box(x0, 0, z0 - 0.12, x1 - x0, H, 0.12, wc, { collide: true, tile: 1 });                         // back
    k.wall(x0, z1, x1 - x0, 0.12, H, wc, id, { tile: 1 });                                             // front (cuts away)
    const far = doorSide === 'r' ? x0 - 0.12 : x1;
    k.box(far, 0, z0 - 0.12, 0.12, H, z1 - z0 + 0.24, wc, { collide: true, tile: 1 });                // far side
    for (const [bx, bz, bw, bd] of [[x0, z0 - 0.12, x1 - x0, 0.12], [far, z0 - 0.12, 0.12, z1 - z0 + 0.24]]) k.box(bx, H, bz, bw, 0.05, bd, k.capMat);
    const tx = doorSide === 'r' ? x0 + 0.35 : x1 - 0.35, face = doorSide === 'r' ? 1 : -1;
    // toilet against the far wall
    k.cbox(tx - face * 0.1, 0, z0 + 0.75, 0.2, 0.75, 0.42, M('whitePaint'));
    k.cbox(tx + face * 0.12, 0, z0 + 0.75, 0.42, 0.38, 0.36, M('whitePaint'));
    k.cbox(tx + face * 0.14, 0.38, z0 + 0.75, 0.44, 0.04, 0.38, C(0xe8e8e8));
    k.collide(tx - 0.35, z0 + 0.5, 0.7, 0.5);
    // tiny sink + mirror on the back wall near the door
    const sx = doorSide === 'r' ? x1 - 0.5 : x0 + 0.5;
    k.cbox(sx, 0.78, z0 + 0.16, 0.34, 0.1, 0.26, M('whitePaint'));
    k.cbox(sx, 0.88, z0 + 0.05, 0.03, 0.14, 0.03, chrome);
    k.wallQuad(sx, 1.45, z0 + 0.01, 0.3, 0.42, mat(T.mirror));
    k.cbox(sx, 1.72, z0 + 0.03, 0.14, 0.06, 0.06, C(0xfff4dc));
    k.cyl(tx + face * 0.05, 0, z1 - 0.3, 0.1, 0.09, 0.28, C(0xdcdcdc), 6);  // little bin
    const p = new THREE.PointLight(0xfff0d8, 1.2, 3.5, 1.5); p.position.set((x0 + x1) / 2, 2.6, (z0 + z1) / 2); k.add(p); k.lights.push(p);
    k.talk((x0 + x1) / 2, (z0 + z1) / 2, 1.1, 'wc' + id, ['A tiny toilet with a tiny sink', 'and an even tinier mirror.', 'Best acoustics in the building.']);
    k.talk(sx, z0 + 0.45, 0.35, 'mirror', []);   // the mirror: Dominic checks himself out (main.js)
  };
  toilet(-8.2, -6.5, -7.1, -4.7, 'r', 'wcL');
  toilet(7.0, 8.7, -7.3, -4.9, 'l', 'wcR');

  // back wall of 296: a low row of windows (behind the couch, the plant and the printer) and a high row above the ticker
  {
    const z = -22.3, X0 = -6.5, X1 = -0.15;
    const holes = [
      { x0: -5.1, x1: -3.95, y0: 0.75, y1: 1.75 }, { x0: -2.95, x1: -2.15, y0: 0.75, y1: 1.75 }, { x0: -1.9, x1: -0.5, y0: 0.75, y1: 1.75 },
      { x0: -5.5, x1: -4.4, y0: 2.55, y1: 3.35 }, { x0: -3.95, x1: -2.55, y0: 2.55, y1: 3.35 }, { x0: -1.9, x1: -0.65, y0: 2.55, y1: 3.35 },
    ];
    const xs = [...new Set([X0, X1, ...holes.flatMap((h) => [h.x0, h.x1])])].sort((a, b) => a - b);
    for (let i = 0; i < xs.length - 1; i++) {      // wall in vertical strips, leaving the window openings out
      const a = xs[i], b = xs[i + 1], in_ = holes.filter((h) => h.x0 <= a + 1e-6 && h.x1 >= b - 1e-6).sort((p, q) => p.y0 - q.y0);
      let y = 0;
      for (const h of in_) { if (h.y0 > y) k.wall(a, z, b - a, 0.3, h.y0 - y, plaster, 'back296', { y0: y, tile: 2 }); y = h.y1; }
      if (H > y) k.wall(a, z, b - a, 0.3, H - y, plaster, 'back296', { y0: y, tile: 2, collide: y < 1 });
    }
    for (const h of holes) shopWindow(h.x0, h.y0, h.x1 - h.x0, h.y1 - h.y0, h.x1 - h.x0 > 1.2 ? 2 : 1, 1, white, z + 0.15, 'back296');
    // the little yard behind it: bricks, a neighbour's back wall, a couple of pots
    k.floorQuad(X0, -25.3, X1 - X0, 3.0, M('courtyardBricks'), 0.001, 1);
    k.collide(X0, -25.3, X1 - X0, 3.0);
    k.wallQuad((X0 + X1) / 2, 3.6, -25.29, X1 - X0, 7.2, M('brickBrown'), 0, 1);
    for (const wx of [-5.0, -3.2, -1.4]) for (const wy of [1.5, 4.9]) k.wallQuad(wx, wy, -25.28, 1.1, 1.6, M('winWhite4'));
    for (const [px, pz, r] of [[-5.9, -24.8, 0.35], [-0.8, -24.9, 0.3], [-3.6, -25.0, 0.25]]) {
      k.cyl(px, 0, pz, r * 0.8, r * 0.7, r * 1.2, M('potTerracotta'), 8);
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 1.3, 0), M('leaves', { flatShading: true })); m.position.set(px, r * 1.9, pz); k.add(m);
    }
  }
  // the LED ticker above the green couch (scrolls things people say; texture animated from main.js)
  k.ticker = createTicker();
  k.cut('back296', k.box(-4.95, 1.86, -22.0, 2.7, 0.52, 0.07, C(0x141416)));
  k.cut('back296', k.wallQuad(-3.6, 2.12, -21.925, 2.56, 0.4, glow(basic(k.ticker.texture), 0.9)));
  k.talk(-3.6, -21.3, 0.6, 'ticker', ['The LED ticker.', 'It knows everything anyone ever said in here.']);
  k.box(-6.5, 0, -40, 6.35, H + 0.05, 14.7, k.capMat, { collide: true }); // closed neighbour block behind the little yard

  // back wall of 297 -> courtyard: door + two windows, two tiers
  {
    const z = -25.3, bw = (a, b, y0, h) => k.wall(a, z, b - a, 0.3, h, plaster, 'back', { y0, tile: 2, collide: y0 < 1 });
    bw(-0.15, 0.6, 0, H); bw(1.6, 2.1, 0, H); bw(4.0, 4.5, 0, H); bw(6.4, 7.0, 0, H);
    bw(0.6, 1.6, 2.5, H - 2.5);
    bw(2.1, 4.0, 0, 0.5); bw(4.5, 6.4, 0, 0.5); bw(2.1, 4.0, 2.35, 0.25); bw(4.5, 6.4, 2.35, 0.25);
    shopWindow(2.1, 0.5, 1.9, 1.85, 2, 3, white, -25.15, 'back'); shopWindow(4.5, 0.5, 1.9, 1.85, 2, 3, white, -25.15, 'back');
    shopWindow(2.1, 2.6, 1.9, 1.0, 2, 2, white, -25.15, 'back'); shopWindow(4.5, 2.6, 1.9, 1.0, 2, 2, white, -25.15, 'back');
    // glazed garden door, standing open into the courtyard
    group(0.6, -25.3, 1.2, () => { k.box(0, 0, -0.03, 1.0, 2.45, 0.05, white); shopWindow(0.06, 0.06, 0.88, 2.33, 1, 4, white, 0, null, 0.06); });
    k.box(0.6, 0, -25.3, 1.0, 0.03, 0.3, M('bluestone'));
    // back facade above (courtyard side), brick upper floors: own cut group, hidden in the overhead view from inside
    k.wall(-0.15, -25.3, 7.15, 0.3, 3 * FLOOR + 0.4, M('brickBrown'), 'backUp', { y0: H, collide: false });
    for (let f = 0; f < 3; f++) for (const wx of [1.6, 3.5, 5.4]) k.cut('backUp', k.wallQuad(wx, H + 0.6 + f * FLOOR + 1.1, -25.31, 1.2, 2.0, M('winWhite4'), Math.PI));
  }

  // ceilings + beams (hidden in the overhead camera)
  const ceil = (x, z, w, d) => {
    const q = new THREE.Mesh(new THREE.PlaneGeometry(w, d), M('plasterWarm'));
    q.rotation.x = Math.PI / 2; q.position.set(x + w / 2, H, z + d / 2); k.add(q); k.ceiling.push(q);
    for (let bz = z + 0.6; bz < z + d - 0.2; bz += 1.05) k.ceiling.push(k.box(x, H - 0.2, bz, w, 0.2, 0.18, M('beam'), { tile: 0.6 }));
    for (let bz = z + 1.1; bz < z + d; bz += 2.1) for (const fx of [x + w * 0.3, x + w * 0.7]) {
      const s = k.cbox(fx, H - 0.01, bz, 0.08, 0.01, 0.08, glow(basic(null, { color: 0xfff6dc }), 0.8)); k.ceiling.push(s);
    }
  };
  ceil(0.15, -25, 6.55, 24.55); ceil(-6.2, -22, 6.05, 21.55);

  // wall sconces (up/down light) with warm glow sprites and a few real point lights
  const sconceM = glow(basic(null, { color: 0xfff1da }), 0.6);
  const sconce = (x, z, facing, light = false) => {
    const y = 2.2;
    k.cbox(x, y - 0.12, z, facing === 'x' ? 0.08 : 0.14, 0.24, facing === 'x' ? 0.14 : 0.08, sconceM);
    for (const dir of [1, -1]) {
      const g = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.0), glowMat);
      g.position.set(x, y + dir * 0.5 - 0.12, z); if (facing === 'x') g.rotation.y = Math.PI / 2;
      g.scale.y = dir; k.add(g); k.glows.push(g);
    }
    if (light) { const p = new THREE.PointLight(0xfff0e4, 2.2, 7, 1.6); p.position.set(x + (facing === 'x' ? (x > 0 ? -0.4 : 0.4) : 0), y, z); k.add(p); k.lights.push(p); }
  };
  [-3.0, -7.6, -20.6, -23.9].forEach((z, i) => sconce(6.68, z, 'x', i % 2 === 0));
  [-2.9, -7.2, -13.2, -21.5].forEach((z, i) => sconce(0.17, z, 'x', i % 2 === 1));
  [-3.0, -9.0, -15.0, -20.0].forEach((z, i) => sconce(z > -10.75 ? -5.76 : -6.18, z, 'x', i % 2 === 0));
  [-7.2, -19.5].forEach((z, i) => sconce(-0.17, z, 'x', i === 0));
  // a couple of warm pendant pools in the middle of the rooms (on more at night)
  for (const [x, z] of [[3.4, -5.0], [3.4, -12.0], [3.4, -17.0], [-3.2, -4.5], [-3.2, -11.0], [-3.2, -17.5]]) { const p = new THREE.PointLight(0xfff6ee, 1.0, 6.5, 1.6); p.position.set(x, 2.9, z); k.add(p); k.lights.push(p); }

  // ============================================================ FURNITURE: helpers
  let plantId = 0;
  const plant = (x, z, h = 1.8, o = {}) => {
    const before = k.parent.children.length;
    plantBody(x, z, h, o);
    // (plants are no longer cut away: hiding/showing them made them blink while you walked past)
  };
  const plantBody = (x, z, h, o) => {
    const potR = o.potR ?? 0.28, potH = o.potH ?? 0.45;
    k.cyl(x, 0, z, potR, potR * 0.8, potH, M(o.pot || 'potWhite'), 8, { collide: true, shadow: true });
    k.cyl(x, potH - 0.02, z, potR * 0.92, potR * 0.92, 0.03, C(0x3a2c22), 8);
    if (o.type === 'bush') {
      for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(rr(0.22, 0.35) * h, 0), M('leaves', { flatShading: true })); m.position.set(x + rr(-0.2, 0.2), potH + rr(0.15, 0.45) * h, z + rr(-0.2, 0.2)); m.rotation.set(rnd() * 3, rnd() * 3, 0); k.add(m); }
      return;
    }
    if (o.type === 'paddle') { // bird of paradise / monstera style: big flat leaves
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + rnd(), len = rr(0.5, 0.8) * h;
        const stem = k.cbox(x, potH, z, 0.03, len, 0.03, C(0x3d5a2e)); stem.position.set(x + Math.cos(a) * 0.12, potH + len / 2, z + Math.sin(a) * 0.12); stem.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
        const leaf = k.cbox(0, 0, 0, 0.32, 0.02, 0.7, M('leaves')); leaf.position.set(x + Math.cos(a) * (0.12 + len * 0.4), potH + len * 0.95, z + Math.sin(a) * (0.12 + len * 0.4)); leaf.rotation.set(0.6, -a + Math.PI / 2, 0);
      }
      return;
    }
    // fiddle-leaf / rubber tree: trunk + stacked low-poly blobs
    k.cyl(x, potH, z, 0.03, 0.045, h - potH - 0.2, M('bark'), 5);
    const n = Math.max(3, Math.round(h * 2));
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(rr(0.18, 0.28) * (1.1 - t * 0.4), 0), M(rnd() < 0.5 ? 'leaves' : 'leavesLight', { flatShading: true }));
      m.position.set(x + rr(-0.22, 0.22), potH + 0.35 + t * (h - potH - 0.35), z + rr(-0.22, 0.22)); m.rotation.set(rnd() * 3, rnd() * 3, 0); k.add(m);
    }
  };

  const CHAIRS = [
    { seat: 'mesh', back: 'mesh', bh: 0.55, arms: true, base: chrome },                 // black mesh
    { seat: 'greyFabric', back: 'greyFabric', bh: 0.5, arms: false, base: black },       // grey task chair
    { seat: 'leather', back: 'leather', bh: 0.78, arms: true, base: chrome, head: true }, // high-back leather
    { seat: 'mesh', back: 'mesh', bh: 0.6, arms: true, base: C(0x5a5d62), aeron: true },  // the Aeron
    { seat: 'blueFabric', back: 'blueFabric', bh: 0.48, arms: false, base: black },      // blue fabric
    { seat: 'whitePaint', back: 'mesh', bh: 0.52, arms: true, base: C(0xdedede) },       // white frame
  ];
  let chairN = 0;
  const officeChair = (x, z, rot, variant) => group(x, z, rot, () => {
    const c = CHAIRS[(variant ?? chairN++) % CHAIRS.length];
    for (let i = 0; i < 5; i++) { const leg = k.cbox(0, 0.06, 0, 0.05, 0.04, 0.32, c.base); leg.rotation.y = (i / 5) * Math.PI * 2; leg.position.set(Math.sin(leg.rotation.y) * 0.14, 0.08, Math.cos(leg.rotation.y) * 0.14); }
    k.cyl(0, 0.08, 0, 0.025, 0.025, 0.36, chrome, 5);
    k.cbox(0, 0.44, 0, 0.5, 0.07, 0.48, M(c.seat));
    const b = k.cbox(0, 0.5, 0.24, c.aeron ? 0.46 : 0.48, c.bh, 0.05, M(c.back)); b.rotation.x = -0.12;
    if (c.aeron) k.cbox(0, 0.5, 0.27, 0.5, 0.06, 0.06, c.base);
    if (c.head) k.cbox(0, 0.5 + c.bh, 0.3, 0.3, 0.16, 0.06, M(c.back));
    if (c.arms) for (const s of [-1, 1]) { k.cbox(s * 0.26, 0.58, 0.02, 0.04, 0.04, 0.3, C(0x1a1a1a)); k.cbox(s * 0.26, 0.46, 0.08, 0.03, 0.12, 0.03, C(0x1a1a1a)); }
  });
  const pinkChair = (x, z, rot) => group(x, z, rot, () => {
    for (let i = 0; i < 4; i++) { const leg = k.cbox(0, 0, 0, 0.04, 0.03, 0.34, chrome); leg.rotation.y = (i / 4) * Math.PI * 2 + 0.78; leg.position.set(Math.sin(leg.rotation.y) * 0.15, 0.04, Math.cos(leg.rotation.y) * 0.15); }
    k.cyl(0, 0.05, 0, 0.02, 0.03, 0.38, chrome, 5);
    k.cbox(0, 0.43, 0, 0.5, 0.06, 0.48, M('pinkLeather'));
    k.cbox(0, 0.48, 0.24, 0.5, 0.48, 0.05, M('pinkLeather')).rotation.x = -0.15;
    for (const s of [-1, 1]) k.cbox(s * 0.27, 0.6, 0.04, 0.03, 0.03, 0.36, chrome);
  });
  const wishbone = (x, z, rot) => group(x, z, rot, () => {
    const oak = M('oak');
    for (const [lx, lz] of [[-0.2, -0.18], [0.2, -0.18], [-0.2, 0.18], [0.2, 0.18]]) k.cbox(lx, 0, lz, 0.04, 0.44, 0.04, oak);
    k.cbox(0, 0.42, 0, 0.46, 0.04, 0.42, M('paperCord'));
    k.cbox(0, 0.68, 0.2, 0.5, 0.05, 0.08, oak);
    k.cbox(0, 0.44, 0.2, 0.03, 0.26, 0.03, oak);
  });
  const stool = (x, z) => { k.cyl(x, 0.66, z, 0.18, 0.17, 0.05, M('oak'), 8); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; const l = k.cbox(x + Math.cos(a) * 0.12, 0, z + Math.sin(a) * 0.12, 0.035, 0.68, 0.035, M('oak')); l.rotation.set(Math.sin(a) * 0.08, 0, -Math.cos(a) * 0.08); } k.cbox(x, 0.25, z, 0.3, 0.025, 0.025, M('oak')); k.collide(x - 0.18, z - 0.18, 0.36, 0.36); };

  const monitor = (x, y, z, rot, on = true, wide = 0.62) => group(x, z, rot, () => {
    k.cbox(0, 0, 0.06, 0.22, 0.015, 0.16, C(0x2a2a2a));
    k.cbox(0, 0, 0.1, 0.04, 0.28, 0.03, C(0x2a2a2a));
    k.cbox(0, 0.12, 0.06, wide, wide * 0.6, 0.035, C(0x1b1b1d));
    // every screen has its own material: off until someone sits down, then it boots (main.js updateScreens)
    const sm = glow(basic(T.screen, { color: 0x7a7a7a }), 0.85);
    const q = k.wallQuad(0, 0.12 + wide * 0.3, 0.035, wide - 0.04, wide * 0.6 - 0.04, sm, Math.PI);
    q.userData.dynamic = true;
    k.screens.push({ m: sm, q, state: 'off', t: 0, idle: 99, next: 0 });
  }, y);

  // a studio desk: light wood top, black X legs, monitor, keyboard, clutter
  const desk = (x, z, rot, o = {}) => group(x, z, rot, () => {
    const w = o.w ?? 1.6, d = o.d ?? 0.8;
    k.cbox(0, 0.72, 0, w, 0.04, d, M(o.top ?? 'lightWood'), { tile: 0.8 });
    for (const s of [-1, 1]) {
      for (const t of [-1, 1]) { const l = k.cbox(s * (w / 2 - 0.08), 0, 0, 0.04, 0.74, 0.04, black); l.position.z = t * (d / 2 - 0.06); }
      k.cbox(s * (w / 2 - 0.08), 0.68, 0, 0.04, 0.04, d - 0.1, black);
    }
    const x1 = k.cbox(0, 0.2, d / 2 - 0.1, w * 1.02, 0.025, 0.025, black); x1.rotation.z = 0.3;
    const seats = o.seats ?? [{ x: o.mx ?? 0, dual: o.dual, on: o.on }];
    if (w > 2.2) for (const t of [-1, 1]) { const l = k.cbox(0, 0, 0, 0.04, 0.74, 0.04, black); l.position.z = t * (d / 2 - 0.06); } // middle legs on long tops
    if (o.monitor !== false) for (const s of seats) {
      monitor(s.x, 0.74, -d / 2 + 0.16, Math.PI, s.on ?? rnd() < 0.6, o.wide ?? 0.62);
      if (s.dual) monitor(s.x + 0.55, 0.74, -d / 2 + 0.2, Math.PI - 0.35, true, 0.5);
      const light = rnd() < 0.4;
      k.cbox(s.x - 0.04, 0.74, 0.1, 0.46, 0.02, 0.16, C(light ? 0xc9cacd : 0x1d1d1f));          // keyboard body
      k.cbox(s.x - 0.04, 0.76, 0.105, 0.42, 0.008, 0.13, mat(light ? T.keyboardLight : T.keyboard)); // keys
      k.cbox(s.x + 0.33, 0.74, 0.11, 0.22, 0.004, 0.19, C(0x2a2c30));                           // mouse pad
      k.cbox(s.x + 0.33, 0.744, 0.12, 0.065, 0.028, 0.11, C(light ? 0xf2f2f2 : 0x151517));      // mouse
      k.cbox(s.x + 0.33, 0.772, 0.095, 0.004, 0.002, 0.04, C(light ? 0xb0b0b4 : 0x3a3a3e));     // mouse button split
      if (o.seats && o.tower) k.cbox(s.x + 0.45, 0, -d / 2 + 0.2, 0.22, 0.48, 0.46, C(0x1d1d1f));
    }
    if (o.printer !== undefined) { // a little office printer on the desk
      k.cbox(o.printer, 0.74, -0.05, 0.48, 0.2, 0.42, C(0xe2e2df));
      k.cbox(o.printer, 0.94, -0.12, 0.42, 0.05, 0.26, C(0x2a2a2c));
      k.cbox(o.printer, 0.86, 0.17, 0.3, 0.012, 0.12, C(0xf6f4ee));
      k.cbox(o.printer + 0.17, 0.94, 0.12, 0.06, 0.01, 0.05, C(0x3fb950));
    }
    if (o.laptop) { k.cbox(-0.45, 0.74, 0.0, 0.34, 0.02, 0.24, C(0x9a9ca0)); const lid = k.cbox(-0.45, 0.76, -0.12, 0.34, 0.22, 0.015, C(0x9a9ca0)); lid.rotation.x = -0.25; }
    if (o.tower && !o.seats) k.cbox(w / 2 - 0.35, 0, -d / 2 + 0.2, 0.22, 0.48, 0.46, C(0x1d1d1f));
    if (o.plant) { k.cyl(-w / 2 + 0.2, 0.74, -d / 2 + 0.2, 0.08, 0.07, 0.14, M('potWhite'), 6); const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), M('leavesLight', { flatShading: true })); m.position.set(-w / 2 + 0.2, 1.0, -d / 2 + 0.2); k.add(m); }
    if (o.bottle) k.cyl(-w / 2 + 0.45, 0.74, -d / 2 + 0.22, 0.04, 0.045, 0.24, C(0xc8302f), 6);
    if (o.lamp) { k.cbox(w / 2 - 0.2, 0.74, -d / 2 + 0.15, 0.03, 0.5, 0.03, black); k.cbox(w / 2 - 0.3, 1.22, -d / 2 + 0.15, 0.22, 0.03, 0.03, black); }
    if (o.papers) for (let i = 0; i < 3; i++) k.cbox(rr(-0.5, 0.5), 0.745 + i * 0.004, rr(0, 0.25), 0.21, 0.004, 0.29, C(0xf4f1ea)).rotation.y = rr(-0.4, 0.4);
    k.shadow(0, 0, w * 1.15, d * 1.3);
  });
  const deskWithChair = (x, z, rot, o = {}) => {
    desk(x, z, rot, o);
    const cd = (o.d ?? 0.8) / 2 + 0.35;
    if (o.chair !== false) officeChair(x + Math.sin(rot) * cd + rr(-0.15, 0.15), z + Math.cos(rot) * cd, rot + rr(-0.4, 0.4), o.chairCol);
    collideRot(x, z, o.w ?? 1.6, o.d ?? 0.8, rot);
  };

  // ============================================================ THE LOUNGE (front of 297)
  // the sofa set sits a bit further in, its back in line with the stair-hall closet
  const SX = -0.37, SZ = -1.0;
  k.floorQuad(1.4, -6.8 + SZ, 4.2, 4.4, M('rug'), 0.012, 1);
  // cloud sofa (modular, bouclé): long run along z facing the Smash TV on the party wall, plus an ottoman
  const boucle = M('boucle', { flatShading: true });
  const roll = (x, y, z, r, len, alongZ = true) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), boucle); m.position.set(x + SX, y, z + SZ); if (alongZ) m.rotation.x = Math.PI / 2; else m.rotation.z = Math.PI / 2; return k.add(m); };
  k.box(3.65 + SX, 0.04, -6.55 + SZ, 1.05, 0.3, 4.1, boucle, { tile: 0.5 });          // plinth
  for (let i = 0; i < 4; i++) {                                                        // seat modules: fat rolls across
    const z = -6.05 + i * 1.0;
    roll(4.1, 0.42, z, 0.2, 0.95, false); roll(4.1, 0.42, z - 0.36, 0.17, 0.95, false);
  }
  roll(4.55, 0.68, -4.5, 0.27, 4.0);                                                    // back roll
  roll(4.12, 0.55, -2.55, 0.22, 1.0, false); roll(4.12, 0.55, -6.45, 0.22, 1.0, false); // arms
  k.box(2.55 + SX, 0.04, -6.45 + SZ, 0.9, 0.24, 0.9, boucle, { tile: 0.5 });          // ottoman
  roll(3.0, 0.34, -6.2, 0.13, 0.86, false); roll(3.0, 0.34, -5.82, 0.13, 0.86, false); roll(3.0, 0.34, -6.58, 0.13, 0.86, false);
  k.collide(3.6 + SX, -6.7 + SZ, 1.3, 4.4); k.collide(2.5 + SX, -6.5 + SZ, 1.0, 1.0);
  k.shadow(4.1 + SX, -4.5 + SZ, 1.6, 4.6);
  k.talk(3.6 + SX, -4.5 + SZ, 1.4, 'sofa', ['The cloud sofa.', 'Big ideas were born here.', '...and some very big naps.']);
  // glass coffee table on a dark wood base (with a spare pair of joy-cons on it)
  k.cbox(2.5 + SX, 0, -4.0 + SZ, 0.5, 0.32, 0.2, M('darkWood')).rotation.y = 0.5;
  const ct = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.03, 3), glass); ct.position.set(2.5 + SX, 0.36, -4.0 + SZ); ct.rotation.y = 0.3; ct.renderOrder = 2; k.add(ct);
  k.cbox(2.4 + SX, 0.38, -3.9 + SZ, 0.3, 0.03, 0.22, C(0x8b2f2f));
  k.cbox(2.55 + SX, 0.38, -4.25 + SZ, 0.1, 0.025, 0.04, C(0xe60012)).rotation.y = 0.4;
  k.cbox(2.62 + SX, 0.38, -4.12 + SZ, 0.1, 0.025, 0.04, C(0x00b4e6)).rotation.y = -0.2;
  k.collide(2.0 + SX, -4.5 + SZ, 1.0, 1.0); k.shadow(2.5 + SX, -4.0 + SZ, 1.3, 1.3);
  // the Smash TV: low media console on the party wall, the Switch in its dock, two joy-cons
  {
    const tz = -6.25;
    k.box(0.15, 0, tz - 0.9, 0.42, 0.44, 1.8, M('darkWood'), { collide: true, tile: 0.5 });
    k.box(0.14, 0.44, tz - 0.92, 0.45, 0.03, 1.84, M('oak'));
    for (const dz of [-0.45, 0.45]) k.wallQuad(0.575, 0.22, tz + dz, 0.8, 0.36, mat(T.cabinet), Math.PI / 2);
    k.cbox(0.19, 0.95, tz, 0.06, 0.82, 1.46, C(0x0e0f11));                     // the TV, wall mounted
    const scr = k.wallQuad(0.225, 1.36, tz, 1.34, 0.74, basic(T.tvSmash), Math.PI / 2);
    k.smashTV = scr;
    k.cbox(0.3, 0.47, tz + 0.55, 0.06, 0.12, 0.2, C(0x2a2a2c));                // Switch dock
    k.cbox(0.34, 0.5, tz + 0.55, 0.02, 0.1, 0.16, C(0x111111));                // console in the dock
    k.cbox(0.34, 0.5, tz + 0.455, 0.022, 0.1, 0.03, C(0xe60012));              // red joy-con
    k.cbox(0.34, 0.5, tz + 0.645, 0.022, 0.1, 0.03, C(0x00b4e6));              // blue joy-con
    k.cbox(0.4, 0.47, tz - 0.5, 0.12, 0.015, 0.17, C(0xd62a2a)).rotation.y = 0.25; // game case
    k.cbox(0.38, 0.47, tz - 0.15, 0.14, 0.05, 0.1, C(0x2b2b2e));               // pro controller
    k.shadow(0.4, tz, 0.7, 2.0);
    k.talk(0.95, tz, 0.9, 'tv', ['The TV. Only ever used for one thing:', 'Super Smash Bros.', 'Friday tournaments. Grudges are real.', 'Nobody pick the same main. House rule.']);
  }
  // tall plants
  plant(6.2, -2.3, 2.1, { type: 'paddle' }); plant(0.75, -7.75, 2.2, { pot: 'potTerracotta' }); plant(6.25, -7.2, 2.6);
  plant(1.9, -0.9, 0.9, { type: 'bush', potR: 0.22, potH: 0.35 });
  k.talk(6.2, -2.3, 0.9, 'plant', ['A very healthy bird of paradise.', 'Somebody here has green fingers.']);
  // the phone booth: white shell, black-framed glass door facing the lounge, plant on top
  {
    const bx0 = 0.2, bx1 = 1.3, bz0 = -2.65, bz1 = -1.45, bh = 2.25;
    k.box(bx0, 0, bz0, bx1 - bx0, 0.08, bz1 - bz0, white);
    k.box(bx0, 0, bz0, 0.08, bh, bz1 - bz0, white);
    k.box(bx0, 0, bz0, bx1 - bx0, bh, 0.08, white);
    k.box(bx0, 0, bz1 - 0.08, bx1 - bx0, bh, 0.08, white);
    k.box(bx0, bh, bz0, bx1 - bx0, 0.08, bz1 - bz0, white);
    k.box(bx1 - 0.06, 0.08, bz0 + 0.06, 0.04, bh - 0.08, 0.05, black); k.box(bx1 - 0.06, 0.08, bz1 - 0.11, 0.04, bh - 0.08, 0.05, black);
    k.box(bx1 - 0.06, 0.08, bz0 + 0.06, 0.04, 0.05, bz1 - bz0 - 0.12, black); k.box(bx1 - 0.06, bh - 0.05, bz0 + 0.06, 0.04, 0.05, bz1 - bz0 - 0.12, black);
    const gq = k.wallQuad(bx1 - 0.04, bh / 2, (bz0 + bz1) / 2, bz1 - bz0 - 0.12, bh - 0.1, glass, Math.PI / 2); gq.renderOrder = 2;
    k.box(bx0 + 0.08, 0.72, bz0 + 0.08, 0.45, 0.04, bz1 - bz0 - 0.16, M('lightWood'));
    k.cbox(bx0 + 0.25, 0.76, (bz0 + bz1) / 2, 0.3, 0.02, 0.22, C(0x9a9ca0));
    k.cbox(bx0 + 0.15, 0.78, (bz0 + bz1) / 2, 0.02, 0.2, 0.3, C(0x1d1d1f)).rotation.z = 0.2;
    k.cyl(bx0 + 0.75, 0, (bz0 + bz1) / 2, 0.16, 0.18, 0.46, black, 8);
    k.box(bx0 + 0.1, bh - 0.3, bz1 - 0.12, bx1 - bx0 - 0.2, 0.15, 0.03, C(0x2b2b2b)); // vent
    const pot = k.cyl(bx0 + 0.85, bh + 0.08, bz0 + 0.35, 0.14, 0.12, 0.18, M('potWhite'), 6);
    for (let i = 0; i < 6; i++) { const lf = new THREE.Mesh(new THREE.IcosahedronGeometry(rr(0.1, 0.16), 0), M('leaves', { flatShading: true })); lf.position.set(bx0 + 0.85 + rr(-0.25, 0.3), bh + 0.25 - i * 0.12, bz0 + 0.35 + rr(-0.2, 0.25)); k.add(lf); }
    const bl = new THREE.PointLight(0xfff2dc, 0.8, 2.5, 1.5); bl.position.set((bx0 + bx1) / 2, 2.0, (bz0 + bz1) / 2); k.add(bl); k.lights.push(bl);
    k.collide(bx0, bz0, bx1 - bx0, bz1 - bz0);
    k.shadow((bx0 + bx1) / 2, (bz0 + bz1) / 2, 1.5, 1.6);
    k.talk(bx1 + 0.2, (bz0 + bz1) / 2, 0.8, 'booth', ['The phone booth.', 'Soundproof-ish. Client calls, focus time,', 'or hiding from the group chat.']);
  }
  // floor lamp + framed art
  k.cyl(6.3, 0, -4.3, 0.12, 0.14, 0.03, black); k.cyl(6.3, 0, -4.3, 0.015, 0.015, 1.6, black, 4); k.cbox(6.3, 1.6, -4.3, 0.3, 0.28, 0.3, mat(null, { color: 0xf5ead2, emissive: 0x6a5530 }));
  k.wallQuad(6.68, 1.7, -3.3, 0.55, 0.75, mat(T.art1), -Math.PI / 2);
  k.wallQuad(0.17, 1.7, -8.6, 0.5, 0.7, mat(T.art2), Math.PI / 2);

  // ============================================================ THE KITCHEN (right wall of 297)
  {
    const cab = M('cabinet');
    k.box(6.05, 0, -14.4, 0.65, 0.88, 6.4, cab, { collide: true, tile: 0.6 });            // base run
    k.box(6.0, 0.88, -14.4, 0.7, 0.04, 6.4, M('travertine'));                             // worktop
    k.box(6.35, 1.55, -12.0, 0.35, 0.8, 4.0, cab, { tile: 0.6 });                          // wall cabinets
    k.box(6.0, 0, -15.9, 0.7, 2.4, 1.5, cab, { collide: true, tile: 0.6 });               // tall unit
    k.box(5.98, 1.0, -15.7, 0.02, 0.55, 0.6, C(0x151515)); k.box(5.98, 0.35, -15.7, 0.02, 0.5, 0.6, C(0x151515)); // ovens
    k.box(6.02, 0.2, -10.0, 0.02, 0.6, 0.6, C(0x7d8085));                                  // dishwasher front
    k.box(6.2, 0.9, -9.3, 0.4, 0.03, 0.55, C(0x9a9ea2));                                   // sink
    k.cbox(6.5, 0.92, -9.0, 0.03, 0.3, 0.03, chrome);
    k.cbox(6.4, 0.92, -11.0, 0.24, 0.32, 0.3, C(0x1a1a1a)); k.cbox(6.4, 1.12, -11.0, 0.18, 0.06, 0.2, C(0xb0b0b0)); // coffee machine
    k.cbox(6.4, 0.92, -12.4, 0.5, 0.02, 0.55, C(0x202020));                                // induction hob
    k.box(6.35, 2.35, -12.7, 0.35, H - 2.35, 0.6, cab);
    k.cyl(6.3, 0.92, -13.4, 0.08, 0.1, 0.2, M('potWhite'), 6);
    plant(6.4, -8.0, 0.4, { type: 'bush', potR: 0.12, potH: 0.0 });
    k.talk(5.6, -11.0, 0.9, 'coffee', ['The coffee machine.', 'The true engine of every deadline.']);
    k.talk(5.6, -9.3, 0.8, 'sink', ['The sink. Remarkably empty.', 'Somebody actually did the dishes!']);
    // travertine island with oak stools
    k.box(3.0, 0, -13.6, 1.5, 0.92, 3.6, M('marble'), { collide: true, shadow: true, tile: 0.9 });
    k.box(2.9, 0.92, -13.7, 1.7, 0.05, 3.8, M('marble'), { tile: 0.9 });
    [-10.4, -11.3, -12.2, -13.1].forEach((z) => stool(2.45, z));
    k.cyl(3.8, 0.97, -10.8, 0.16, 0.1, 0.1, C(0xd9d4c8), 8);
    for (let i = 0; i < 4; i++) k.cyl(3.8 + rr(-0.06, 0.06), 1.03, -10.8 + rr(-0.06, 0.06), 0.05, 0.05, 0.06, C(pick([0xe08a2a, 0xc23b2b, 0x9bbb3a])), 5);
    k.cyl(3.9, 0.97, -12.6, 0.09, 0.1, 0.18, C(0xd93a32), 6);   // the red kettle
    k.talk(3.75, -11.8, 1.3, 'island', ['The marble kitchen island.', 'Lunch HQ. Gossip HQ. Everything HQ.']);
  }

  // ============================================================ DINING (dark oval table)
  {
    const tx = 3.4, tz = -16.7;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.05, 14), M('darkWood'));
    top.scale.set(1.6, 1, 0.65); top.position.set(tx, 0.74, tz); k.add(top);
    k.cbox(tx - 0.8, 0, tz, 0.3, 0.72, 0.35, M('darkWood')); k.cbox(tx + 0.8, 0, tz, 0.3, 0.72, 0.35, M('darkWood'));
    k.collide(tx - 1.6, tz - 0.62, 3.2, 1.24); k.shadow(tx, tz, 3.6, 1.6);
    [[-0.9, -0.95, 0], [0, -0.95, 0], [0.9, -0.95, 0], [-0.9, 0.95, Math.PI], [0, 0.95, Math.PI], [0.9, 0.95, Math.PI], [-1.95, 0, -Math.PI / 2], [1.95, 0, Math.PI / 2]]
      .forEach(([dx, dz, r]) => wishbone(tx + dx, tz + dz, r));
    k.cyl(tx + 0.3, 0.77, tz, 0.12, 0.09, 0.08, C(0xc8b89a), 8);
    k.talk(tx, tz, 1.9, 'dining', ['The long dark dining table.', 'Friday drinks start here.', 'They rarely end here.']);
    plant(0.7, -18.9, 1.9, { type: 'paddle', pot: 'potWhite' });
    k.box(6.62, 1.05, -18.0, 0.06, 0.85, 1.5, C(0x101214));
    k.wallQuad(6.6, 1.47, -17.25, 1.4, 0.75, mat(T.tvMeeting), -Math.PI / 2);
    k.talk(6.1, -17.25, 0.9, 'diningtv', ['The dining screen.', 'Friday: music videos. Monday: dailies.']);
  }

  // ============================================================ GLASS PARTITION + MEETING ROOM
  {
    const z = -19.5;
    const posts = [0.15, 1.15, 2.15, 3.3, 4.45, 5.6, 6.7];
    posts.forEach((px) => k.box(px - 0.03, 0, z - 0.03, 0.06, H, 0.06, steel));
    const OPEN = 1;   // the panel between posts 1 and 2 is an open doorway into the meeting room
    for (const [a, b] of [[0.15, posts[OPEN]], [posts[OPEN + 1], 6.7]]) { k.box(a, 0, z - 0.025, b - a, 0.06, 0.05, steel); k.box(a, 2.4, z - 0.025, b - a, 0.05, 0.05, steel); }
    k.box(0.15, H - 0.06, z - 0.025, 6.55, 0.06, 0.05, steel);
    for (let i = 0; i < posts.length - 1; i++) {
      if (i === OPEN) { k.floorQuad(posts[i], z - 0.1, posts[i + 1] - posts[i], 0.2, M('bluestone'), 0.008, 0.5); continue; }
      for (let r = 1; r <= 2; r++) k.box(posts[i], (2.4 * r) / 3, z - 0.02, posts[i + 1] - posts[i], 0.03, 0.04, steel);
      const gq = k.wallQuad((posts[i] + posts[i + 1]) / 2, H / 2, z, posts[i + 1] - posts[i], H, glass); gq.renderOrder = 2;
      k.collide(posts[i], z - 0.05, posts[i + 1] - posts[i], 0.1);
    }
    // the opening between posts 1 and 2 is the way in (no door)
    // a long bright linear pendant: the meeting room is the brightest room in the building
    k.cbox(3.6, 2.86, -22.6, 0.14, 0.06, 2.9, C(0x1d1d1f), { ceiling: true });
    k.cbox(3.6, 2.845, -22.6, 0.1, 0.02, 2.8, glow(basic(null, { color: 0xffffff }), 0.8), { ceiling: true });
    for (const dz of [-1.2, 1.2]) k.cbox(3.6, 2.92, -22.6 + dz, 0.01, H - 2.92, 0.01, C(0x1d1d1f), { ceiling: true });
    for (const zz of [-23.6, -22.6, -21.6]) { const p = new THREE.PointLight(0xf3f5ff, 1, 7.5, 1.3); p.position.set(3.6, 2.7, zz); p.userData.boost = 2.4; k.add(p); k.lights.push(p); }
    // tables pushed together, light wood, black trestle legs
    const mt = (x, zz) => {
      k.box(x, 0.73, zz, 1.6, 0.04, 2.6, M('lightWood'), { tile: 0.8 });
      for (const lx of [x + 0.15, x + 1.45]) { k.box(lx - 0.02, 0, zz + 0.2, 0.04, 0.73, 0.04, black); k.box(lx - 0.02, 0, zz + 2.36, 0.04, 0.73, 0.04, black); }
    };
    mt(2.0, -23.9); mt(3.62, -23.9); k.collide(2.0, -23.9, 3.22, 2.6); k.shadow(3.6, -22.6, 3.8, 3.2);
    k.cbox(3.4, 0.77, -22.4, 0.12, 0.02, 0.12, C(0x2a2a2a)); k.cbox(4.0, 0.77, -22.9, 0.15, 0.03, 0.08, C(0x1a1a1a));
    [-23.3, -22.4, -21.5].forEach((zz) => { pinkChair(1.55, zz, -Math.PI / 2); pinkChair(5.65, zz, Math.PI / 2); });
    pinkChair(2.8, -20.85, 0); pinkChair(4.4, -20.8, 0.2);
    // big screen on the right wall
    k.box(6.62, 1.05, -23.3, 0.06, 1.0, 1.7, C(0x101214));
    k.wallQuad(6.6, 1.55, -22.45, 1.6, 0.9, mat(T.tvMeeting), -Math.PI / 2);
    k.cbox(6.6, 2.08, -22.45, 0.06, 0.05, 0.25, C(0x222222));
    plant(6.3, -24.6, 2.8, { pot: 'potWhite', potR: 0.3 }); plant(0.6, -24.5, 1.7, { type: 'paddle' });
    k.talk(3.6, -22.6, 2.0, 'meeting', ['The meeting room.', 'Where renders get approved...', '...or sent back for "one more small tweak".']);
    k.talk(6.1, -22.45, 0.9, 'mtv', ['The meeting room screen.', 'Someone left a 3D turntable on pause.']);
    k.talk(1.65, -19.5, 0.8, 'glassdoor', ['A steel and glass door.', 'Very Amsterdam-loft. Very fingerprint-y.']);
  }

  // ============================================================ THE WORKFLOOR (296)
  {
    // curtains flanking the front windows + the ornate double door from inside
    for (const cx of [-5.35, -1.15]) for (const s of [-1, 1]) k.cbox(cx + s * 0.75, 0, -0.55, 0.32, 3.4, 0.12, M('curtain'));
    k.cbox(-3.2, 3.4, -0.55, 6.0, 0.05, 0.05, black);

    // a pod = four desks back to back (2 x 2), every seat with monitor + tower, chairs on the outside
    const pod = (x0, x1, cz, o = {}) => {
      const dw = (x1 - x0) / 2, dd = o.dd ?? 0.75;
      if (o.seamless) {
        for (const side of [-1, 1]) {
          const dz = cz + side * dd / 2, rot = side < 0 ? Math.PI : 0;
          // seat offsets in desk-local x (the back row is rotated 180deg, so mirror them)
          const seats = [0, 1].map((i) => { const key = `${i}${side}`; const lx = (x0 + dw * (i + 0.5)) - (x0 + x1) / 2; return { x: side < 0 ? -lx : lx, dual: (o.dual || []).includes(key), on: !(o.off || []).includes(key) }; });
          desk((x0 + x1) / 2, dz, rot, { w: x1 - x0, d: dd, seats, tower: true, plant: (o.plant || []).some((q) => q.endsWith(String(side))), papers: rnd() < 0.6, lamp: (o.lamp || []).some((q) => q.endsWith(String(side))) });
          for (let i = 0; i < 2; i++) officeChair(x0 + dw * (i + 0.5) + rr(-0.15, 0.15), dz + side * (dd / 2 + 0.33), rot + rr(-0.35, 0.35));
        }
        k.collide(x0, cz - dd, x1 - x0, dd * 2);
        return;
      }
      for (let i = 0; i < 2; i++) {
        const cx = x0 + dw * (i + 0.5);
        for (const side of [-1, 1]) { // -1 = back row (chairs on the -z side)
          const dz = cz + side * dd / 2;
          const rot = side < 0 ? Math.PI : 0;
          const key = `${i}${side}`;
          desk(cx, dz, rot, { w: dw - 0.04, d: dd, tower: true, on: !(o.off || []).includes(key), dual: (o.dual || []).includes(key), plant: (o.plant || []).includes(key), bottle: (o.bottle || []).includes(key), papers: rnd() < 0.4, lamp: (o.lamp || []).includes(key) });
          officeChair(cx + rr(-0.15, 0.15), dz + side * (dd / 2 + 0.33), rot + rr(-0.35, 0.35));
        }
      }
      k.collide(x0, cz - dd, x1 - x0, dd * 2);
    };
    // along the outer wall at the back (three pods)
    pod(-6.15, -3.3, -19.1, { seamless: true, dual: ['01'], plant: ['1-1'], lamp: ['01'] });
    pod(-6.15, -3.3, -16.3, { seamless: true, plant: ['0-1'] });
    pod(-6.15, -3.3, -12.6, { seamless: true, dual: ['11', '0-1'], plant: ['01'] });
    // the two big pods near the front
    pod(-4.5, -0.35, -6.25, { dual: ['1-1'], plant: ['01', '1-1'], bottle: ['11'] });
    pod(-4.9, -0.55, -2.65, { off: ['01'], lamp: ['11'] });
    k.talk(-5.3, -13.35, 0.8, 'freedesk', ['A tidy desk with nobody at it.', 'CALLING ALL CREATORS!', 'FREELANCE DESK AVAILABLE.']);
    k.talk(-4.9, -16.3, 1.6, 'workstation', ['A beast of a workstation.', 'The fans sound like a jet engine.', 'Must be a heavy render.']);
    // one desk against the party wall
    desk(-0.6, -12.95, -Math.PI / 2, { w: 2.3, d: 0.8, top: 'whitePaint', tower: true, seats: [{ x: 0.1, dual: true, on: true }], lamp: true, papers: true });
    officeChair(-1.35, -12.85, -Math.PI / 2 + 0.2);
    k.collide(-1.0, -14.15, 0.85, 2.4);
    k.talk(-0.9, -12.95, 1.0, 'desk', ['A solo desk with a view of the wall.', 'Peak focus, apparently.']);
    // a single row of desks in the back-right corner, the printer at the end of it
    desk(-1.25, -20.85, Math.PI, { w: 2.2, d: 0.75, tower: true, printer: -0.85, seats: [{ x: 0.1, on: true, dual: true }], papers: true });
    desk(-1.25, -20.1, 0, { w: 2.2, d: 0.75, tower: true, seats: [{ x: -0.1, on: true }], papers: true });
    officeChair(-1.35 + rr(-0.1, 0.1), -21.6, Math.PI + rr(-0.3, 0.3));
    officeChair(-1.35 + rr(-0.1, 0.1), -19.35, rr(-0.3, 0.3));
    k.collide(-2.35, -21.225, 2.2, 1.5);
    // closets (white, built-in)
    const closet = (x0, z0, w, d) => {
      k.box(x0, 0, z0, w, 2.2, d, C(0x1d1d1f), { collide: true, shadow: true, tile: 0.6 });
      const front = w < d ? (x0 < -3 ? x0 + w + 0.005 : x0 - 0.005) : null;
      for (let i = 1; i < 3; i++) k.box(front - 0.005, 0.05, z0 + (d * i) / 3 - 0.005, 0.01, 2.1, 0.01, C(0x3a3a3e));
      k.talk(x0 + w / 2, z0 + d / 2, 0.9, 'closet', ['A big black closet.', 'Cables. Adapters. A drone. Three more cables.']);
    };
    closet(-6.2, -22.0, 0.62, 1.55);
    closet(-0.77, -16.05, 0.62, 1.55);
    // the cyan couch against the back wall
    {
      const cyan = M('cyanFabric', { flatShading: true });
      k.box(-5.15, 0.05, -21.95, 2.0, 0.38, 0.85, cyan, { collide: true, shadow: true, tile: 0.5 });
      k.box(-5.15, 0.4, -21.95, 2.0, 0.42, 0.22, cyan, { tile: 0.5 });
      k.box(-5.2, 0.05, -21.95, 0.2, 0.62, 0.85, cyan); k.box(-3.25, 0.05, -21.95, 0.2, 0.62, 0.85, cyan);
      for (const cx of [-4.65, -3.75]) { const c = new THREE.Mesh(new THREE.SphereGeometry(0.4, 7, 3), cyan); c.scale.set(1.05, 0.28, 0.75); c.position.set(cx, 0.48, -21.45); k.add(c); }
      k.cbox(-4.9, 0.6, -21.7, 0.32, 0.3, 0.12, M('boucle', { flatShading: true })).rotation.z = 0.3;
      // a cherry-red SG-style guitar left lying on the cushions (definitely not a real Gibson)
      const sg = group(-4.25, -21.42, 0.22, () => {
        const cherry = C(0x8a1616), dark = C(0x1a1414), gold = C(0xd8b24a);
        k.cbox(0, 0, 0, 0.36, 0.045, 0.3, cherry);                                           // body
        for (const s of [-1, 1]) { const h = k.cbox(0.2, 0, s * 0.095, 0.14, 0.045, 0.07, cherry); h.rotation.y = -s * 0.45; } // the devil horns
        k.cbox(0.02, 0.045, -0.04, 0.22, 0.005, 0.13, dark);                                 // pickguard
        for (const px of [-0.03, 0.1]) k.cbox(px, 0.046, 0, 0.035, 0.012, 0.09, C(0xc9c9c9)); // humbuckers
        k.cbox(-0.11, 0.046, 0, 0.025, 0.012, 0.1, C(0xc9c9c9));                            // bridge
        for (const [kx, kz] of [[-0.12, 0.08], [-0.06, 0.1], [-0.14, 0.12], [-0.08, 0.135]]) k.cyl(kx, 0.045, kz, 0.013, 0.013, 0.014, gold, 6);
        k.cbox(0.47, 0.012, 0, 0.56, 0.026, 0.055, C(0x5a3a22));                            // neck
        k.cbox(0.47, 0.038, 0, 0.56, 0.006, 0.05, C(0x2a1c14));                             // fretboard
        k.cbox(0.82, 0.01, 0, 0.15, 0.022, 0.09, dark);                                     // headstock
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.cbox(0.77 + i * 0.045, 0.02, s * 0.055, 0.012, 0.012, 0.02, C(0xd0d0d0));
      }, 0.6);
      sg.rotation.z = -0.06;
      sg.traverse((o) => (o.userData.dynamic = true)); k.couchGuitar = sg;   // Owen picks it up to play (crew.js)
      k.talk(-4.15, -21.1, 1.1, 'couch', ['The green couch, with a cherry-red guitar on it.', 'Totally-not-a-Gibson SG. Three chords and', 'a dream, during every render.']);
    }
    // printer in the back corner, plants
    k.talk(-0.6, -21.4, 0.8, 'printer', ['The printer.', 'It senses fear. And deadlines.']);
    plant(-2.85, -21.6, 1.9, { type: 'paddle' });
    // the jukebox against the party wall, with the studio iPad hooked into it (see main.js for the music)
    {
      const wood = M('darkWood'), chrome2 = C(0xd8d8dc);
      const glowA = glow(basic(null, { color: 0xff8a2a }), 0.9), glowB = glow(basic(null, { color: 0xffd04a }), 0.9);
      const jb = group(-0.48, -18.3, -Math.PI / 2, () => {
        k.cbox(0, 0, 0, 0.9, 1.1, 0.55, wood);                                              // cabinet
        const arch = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.55, 14, 1, false, -Math.PI / 2, Math.PI), wood);
        arch.rotation.x = -Math.PI / 2; arch.position.set(0, 1.1, 0); k.add(arch);           // rounded top
        const tube = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.03, 4, 14, Math.PI), glowA);
        tube.position.set(0, 1.1, 0.285); k.add(tube);                                       // glowing arch tube
        for (const s of [-1, 1]) k.cbox(s * 0.4, 0.08, 0.285, 0.05, 1.02, 0.03, glowA);    // side tubes
        const inner = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.018, 4, 12, Math.PI), glowB);
        inner.position.set(0, 1.1, 0.29); k.add(inner);
        k.wallQuad(0, 0.98, 0.282, 0.56, 0.34, basic(T.jukeWindow));                       // record window
        k.wallQuad(0, 0.42, 0.282, 0.56, 0.42, mat(T.grille));                             // speaker grille
        k.cbox(0, 0.72, 0.29, 0.66, 0.03, 0.04, chrome2); k.cbox(0, 0.16, 0.29, 0.66, 0.03, 0.04, chrome2);
        k.cbox(0, 0, 0.02, 0.94, 0.06, 0.6, chrome2);                                       // plinth
        // little side table with the iPad on a stand, cable running into the jukebox
        k.cyl(0.75, 0, 0.05, 0.2, 0.2, 0.02, C(0xf2f2f2), 10); k.cyl(0.75, 0, 0.05, 0.025, 0.025, 0.62, C(0xf2f2f2), 6);
        k.cyl(0.75, 0.62, 0.05, 0.21, 0.21, 0.025, C(0xf2f2f2), 10);
        const pad = group(0.75, 0.0, 0, () => {
          k.cbox(0, 0, 0, 0.24, 0.17, 0.012, C(0x1b1b1e));
          k.wallQuad(0, 0.085, 0.007, 0.2, 0.15, basic(T.ipad));
        }, 0.66); pad.rotation.x = -0.35; pad.position.z = 0.02;
        k.cbox(0.75, 0.645, -0.07, 0.04, 0.03, 0.06, C(0xd0d0d0));                          // stand foot
        k.cbox(0.6, 0.0, -0.18, 0.3, 0.008, 0.008, C(0xf4f4f4));                            // cable along the floor
      });
      jb.traverse((o) => (o.userData.dynamic = true));
      k.jukebox = { x: -0.48, z: -18.3, glow: [glowA, glowB] };
      k.collide(-0.78, -18.75, 0.63, 1.45);
      k.shadow(-0.5, -18.1, 0.9, 1.6);
      k.talk(-1.1, -18.1, 0.9, 'jukebox', ['The jukebox, hooked up to the studio iPad.', 'Somebody always has a playlist ready.']);
    } plant(-0.55, -1.15, 1.9);
    plant(-5.42, -10.35, 1.2, { type: 'bush' });
    // Frietje's bed, out in the open behind Rein and Tom's desks (Frietje herself: see crew.js)
    const bed = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.12, 4, 10), C(0x5a2e28)); bed.rotation.x = -Math.PI / 2; bed.position.set(-0.8, 0.1, -8.6); k.add(bed);
    k.cyl(-0.8, 0, -8.6, 0.31, 0.31, 0.06, C(0x6e3a33), 10);
    k.talk(-0.8, -8.6, 1.0, 'dogbed', ["Frietje's bed.", 'Hers. Nobody else\'s. Ever.']);
    // coat rack, art, fan, bin
    k.cyl(-5.35, 0, -1.6, 0.22, 0.25, 0.03, black); k.cyl(-5.35, 0, -1.6, 0.025, 0.025, 1.75, black, 4);
    for (let i = 0; i < 4; i++) { const a = k.cbox(-5.35, 1.6, -1.6, 0.03, 0.03, 0.35, black); a.rotation.set(0.5, i * Math.PI / 2, 0); }
    k.cbox(-5.25, 0.9, -1.55, 0.25, 0.8, 0.2, C(0x2f3b2e));
    k.collide(-5.6, -1.85, 0.5, 0.5);
    k.wallQuad(-5.76, 1.6, -3.9, 0.45, 0.6, mat(T.art3), Math.PI / 2);
    k.wallQuad(-5.76, 1.6, -8.0, 0.5, 0.7, mat(T.art1), Math.PI / 2);
    k.cyl(-5.4, 0, -8.9, 0.18, 0.2, 0.03, C(0xdcdcdc)); k.cyl(-5.4, 0, -8.9, 0.02, 0.02, 1.2, C(0xdcdcdc), 4);
    k.cyl(-5.4, 1.2, -8.9, 0.25, 0.25, 0.08, C(0xe8e8e8), 10).rotation.x = Math.PI / 2;
    k.talk(-5.2, -8.9, 0.7, 'fan', ['A standing fan.', 'In the summer, it is the most popular colleague.']);
    k.cyl(-2.2, 0, -9.6, 0.13, 0.13, 0.4, C(0x1d1d1d), 8, { collide: true });
  }

  // ============================================================ COURTYARD
  {
    k.floorQuad(-0.15, -33, 7.45, 7.7, M('courtyardBricks'), 0.001, 1);
    const cw = (x, z, w, d, h = 3.2) => { k.box(x, 0, z, w, h, d, M('courtWall'), { collide: true, tile: 2 }); k.box(x - 0.02, 0, z - 0.02, w + 0.04, 0.4, d + 0.04, M('plinth')); };
    cw(-0.15, -33.3, 0.3, 8.0);
    cw(7.0, -33.3, 0.3, 8.0, 3.6);
    k.box(-0.15, 0, -33.3, 7.15, 2.2, 0.3, M('fence'), { collide: true, tile: 1 });
    k.box(-0.15, 2.2, -33.3, 7.15, 1.0, 0.3, M('courtWall'));
    // little shed with a dark door at the back right
    k.box(4.6, 0, -33.0, 2.4, 2.6, 2.0, M('courtWall'), { collide: true, tile: 2 });
    k.box(4.6, 0, -31.0, 2.4, 0.4, 0.03, M('plinth'));
    k.wallQuad(5.8, 1.05, -30.98, 0.85, 2.0, M('blackDoor'));
    k.box(4.5, 2.6, -33.1, 2.6, 0.12, 2.3, M('roof'));
    // the tree
    k.cyl(1.6, 0, -30.8, 0.1, 0.16, 2.4, M('bark'), 6, { collide: true });
    const tb = [[1.6, 2.8, -30.8, 1.3], [0.9, 2.4, -30.2, 0.9], [2.3, 3.2, -31.3, 1.0], [1.4, 3.6, -31.2, 0.9], [2.4, 2.2, -30.2, 0.7]];
    for (const [x, y, z, r] of tb) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), M('leavesLight', { flatShading: true })); m.position.set(x, y, z); m.rotation.set(rnd() * 3, rnd() * 3, 0); k.add(m); }
    k.shadow(1.6, -30.8, 3.2, 3.2);
    k.talk(1.6, -30.8, 1.4, 'tree', ['The courtyard tree.', 'A green little secret in the middle of the city.']);
    plant(0.4, -26.2, 1.0, { type: 'bush', pot: 'potTerracotta' }); plant(6.5, -26.0, 1.3, { type: 'bush', pot: 'potTerracotta' });
    // bench + tall grasses
    k.box(3.0, 0, -32.6, 1.3, 0.45, 0.45, M('oak'), { collide: true });
    for (let i = 0; i < 8; i++) { const g = k.cbox(0.3 + rr(0, 0.6), 0, -28 - rr(0, 2.5), 0.04, rr(0.5, 1.0), 0.04, C(0x8a9a4a)); g.rotation.set(rr(-0.3, 0.3), 0, rr(-0.3, 0.3)); }
    k.talk(3.65, -32.0, 0.9, 'bench', ['A quiet bench.', 'Phone-call spot. Thinking spot. Sun spot.']);
  }

  return k;
}
