// Chunky Legends-proportioned avatar: big head, short body, swinging limbs.
// Used for Dominic and for the whole crew (see crew.js for everyone's look).
//
// Look options: skin, hair (colour), hairStyle (short|long|bob|bun|ponytail|curly|afro|buzz|slick),
// shirt, pants, shoes, soles, jacket, accent, apron, hat {type: bucket|beanie|cap|chef, color},
// beard, glasses (true | 'shades'), slim, tall, buff, keychain, pantsSheen, shadow (false = no shadow casting),
// hairStyle 'bald' | 'braids', hat type 'cone' (straw, with band) or cap with a logo colour, scarf [c1, c2, c3], skirt, collar, sweater (second colour: a gradient knit),
// chin (a big one), earrings, chain (neck chain colour), wide (baggy trousers), stripes (shirt stripe colour).
//
// Animation: api.pose = 'stand' | 'sit'   and   api.arms = 'none' | 'type' | 'phone' | 'wipe' | 'dap' |
// 'talk' | 'game' | 'menace' | 'yoga' | 'facepalm'.  api.sitH = hip height offset when sitting.
import * as THREE from 'three';
import { mat } from './kit.js';

function faceTexture({ skin, hair, eyes = '#1b1b1b', beard, glasses, long }) {
  const cv = document.createElement('canvas'); cv.width = 16; cv.height = 16;
  const g = cv.getContext('2d');
  g.fillStyle = skin; g.fillRect(0, 0, 16, 16);
  g.fillStyle = hair; g.fillRect(0, 0, 16, 4); g.fillRect(0, 4, 2, long ? 9 : 3); g.fillRect(14, 4, 2, long ? 9 : 3);
  g.fillStyle = eyes; g.fillRect(4, 7, 2, 3); g.fillRect(10, 7, 2, 3);
  g.fillStyle = '#ffffff'; g.fillRect(4, 7, 1, 1); g.fillRect(10, 7, 1, 1);
  if (beard) { g.fillStyle = beard; g.fillRect(2, 11, 12, 5); g.fillRect(2, 9, 2, 2); g.fillRect(12, 9, 2, 2); }
  g.fillStyle = beard ? '#5a3030' : 'rgba(0,0,0,0.25)'; if (!beard) g.fillRect(7, 11, 2, 1);
  g.fillStyle = beard ? '#7a3a36' : '#c0605a'; g.fillRect(6, 12, 4, 1);
  if (glasses === 'shades') { g.fillStyle = '#111'; g.fillRect(3, 7, 4, 3); g.fillRect(9, 7, 4, 3); g.fillRect(7, 7, 2, 1); }
  else if (glasses) {
    g.fillStyle = '#222';
    for (const x0 of [3, 9]) { g.fillRect(x0, 6, 4, 1); g.fillRect(x0, 10, 4, 1); g.fillRect(x0, 6, 1, 5); g.fillRect(x0 + 3, 6, 1, 5); }
    g.fillRect(7, 7, 2, 1);
  }
  const t = new THREE.CanvasTexture(cv);
  t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// black nylon track-pant texture: subtle sheen stripe + a velcro strip down the side
function pantsTexture(base) {
  const cv = document.createElement('canvas'); cv.width = 8; cv.height = 16;
  const g = cv.getContext('2d');
  const c = '#' + new THREE.Color(base).getHexString();
  g.fillStyle = c; g.fillRect(0, 0, 8, 16);
  g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(2, 0, 1, 16);           // nylon sheen
  g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(5, 3, 1, 9);
  g.fillStyle = '#2c2c30'; g.fillRect(7, 0, 1, 16);                          // velcro strip
  for (let y = 0; y < 16; y += 2) { g.fillStyle = '#3a3a40'; g.fillRect(7, y, 1, 1); }
  const t = new THREE.CanvasTexture(cv);
  t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const boxGeo = new Map();
function geo(w, h, d) { const k = `${w},${h},${d}`; if (!boxGeo.has(k)) boxGeo.set(k, new THREE.BoxGeometry(w, h, d)); return boxGeo.get(k); }

export function buildAvatar(o = {}) {
  const skin = o.skin ?? '#e9b994', hair = o.hair ?? '#3a2a22', shirt = o.shirt ?? 0x3f6fb5, pants = o.pants ?? 0x2b2d36, shoes = o.shoes ?? 0xf2f2f2;
  const style = o.hairStyle ?? 'short', bald = style === 'bald';
  const castShadow = o.shadow !== false;
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const M = (c) => mat(null, { color: c });
  const box = (w, h, d, m, parent, x = 0, y = 0, z = 0) => { const b = new THREE.Mesh(geo(w, h, d), m); b.position.set(x, y, z); b.castShadow = castShadow; parent.add(b); return b; };
  const pantsM = o.pantsSheen ? new THREE.MeshLambertMaterial({ map: pantsTexture(pants) }) : M(pants);
  const tw = o.buff ? 0.47 : o.slim ? 0.33 : 0.36;     // torso width (buff: broad shoulders)
  const td = o.buff ? 0.27 : 0.22, th = o.tall ? 0.53 : 0.42, lh = o.tall ? 1.22 : 1, hipY = 0.52 * lh;   // depth, torso height, leg stretch

  // legs (pivot at hip)
  const legs = [-1, 1].map((s) => {
    const p = new THREE.Group(); p.position.set(s * (o.buff ? 0.11 : 0.09), hipY, 0); p.scale.y = lh; body.add(p);
    if (o.wide) box(0.16, 0.42, 0.17, pantsM, p, 0, -0.21, 0); else box(0.13, 0.42, 0.14, pantsM, p, 0, -0.21, 0);
    box(0.15, 0.07, 0.22, M(shoes), p, 0, -0.45, -0.03);
    if (o.soles !== undefined) box(0.155, 0.025, 0.225, M(o.soles), p, 0, -0.49, -0.03);
    return p;
  });
  // torso
  const torso = new THREE.Group(); torso.position.y = hipY; body.add(torso);
  const topCol = o.jacket ?? shirt;
  box(tw, th, td, M(topCol), torso, 0, th / 2, 0);
  if (o.jacket !== undefined) box(0.12, 0.4, 0.01, M(shirt), torso, 0, 0.21, -0.112);         // open jacket: shirt peeks through
  if (o.accent !== undefined) box(tw + 0.01, 0.035, 0.225, M(o.accent), torso, 0, 0.3, 0);     // a stripe across the chest
  if (o.apron !== undefined) box(0.3, 0.55, 0.012, M(o.apron), torso, 0, 0.05, -0.116);
  if (o.sweater !== undefined) {   // gradient knit: the second colour creeps up from the hem in bands
    const a = new THREE.Color(topCol), b = new THREE.Color(o.sweater);
    for (let i = 0; i < 3; i++) box(tw + 0.012, th * 0.16, td + 0.012, M(a.clone().lerp(b, (i + 1) / 3)), torso, 0, th * (0.1 + i * 0.16), 0);
  }
  if (o.stripes !== undefined) for (let i = 0; i < 3; i++) box(tw + 0.008, 0.03, td + 0.008, M(o.stripes), torso, 0, th * (0.3 + i * 0.2), 0);
  if (o.skirt !== undefined) box(tw + 0.08, 0.22, td + 0.1, M(o.skirt), torso, 0, -0.06, 0);
  if (o.collar !== undefined) for (const s of [-1, 1]) box(0.1, 0.03, 0.08, M(o.collar), torso, s * 0.06, th - 0.01, -td / 2 + 0.02).rotation.z = s * 0.25;
  if (o.chain !== undefined) box(0.16, 0.025, 0.012, mat(null, { color: o.chain, emissive: 0x3a2a08 }), torso, 0, th - 0.07, -td / 2 - 0.006);
  if (o.scarf) {   // a loud graphic scarf: a loop round the neck, both ends hanging down the front
    const [c1, c2, c3] = o.scarf.map((c) => M(c));
    box(tw * 0.75, 0.07, td + 0.05, c1, torso, 0, th - 0.02, 0);
    for (const [x, len] of [[-0.06, 0.34], [0.06, 0.26]]) for (let i = 0; i * 0.06 < len; i++) box(0.07, 0.06, 0.03, [c1, c2, c3][i % 3], torso, x, th - 0.08 - i * 0.06, -td / 2 - 0.02);
  }
  box(tw + 0.01, 0.06, td + 0.01, pantsM, torso, 0, 0.02, 0);
  // arms (pivot at shoulder)
  const skinM = mat(null, { color: new THREE.Color(skin) });
  const arms = [-1, 1].map((s) => {
    const p = new THREE.Group(); p.position.set(s * (tw / 2 + (o.buff ? 0.08 : 0.06)), th - 0.02, 0); torso.add(p);
    const sleeve = o.tank ? skinM : M(topCol);   // tank top: bare arms
    if (o.buff) { box(0.16, 0.32, 0.17, sleeve, p, 0, -0.14, 0); box(0.13, 0.11, 0.13, skinM, p, 0, -0.34, 0); }   // big arms
    else { box(0.11, 0.3, 0.12, sleeve, p, 0, -0.13, 0); box(0.1, 0.1, 0.1, skinM, p, 0, -0.32, 0); }
    return p;
  });
  // hand props (shown by the arm poses)
  const phone = box(0.03, 0.12, 0.07, M(0x15161a), arms[1], 0.02, -0.36, -0.02); phone.visible = false;
  const cloth = box(0.12, 0.03, 0.1, M(0xf2c94c), arms[1], 0, -0.38, 0); cloth.visible = false;
  const pad = box(0.24, 0.05, 0.09, M(0x2b2b2e), arms[0], 0.12, -0.38, -0.02); pad.visible = false;   // Switch pro controller
  // a ciggie between the fingers, with a glowing tip
  const cig = new THREE.Group(); cig.position.set(0, -0.37, -0.05); arms[1].add(cig); cig.visible = false;
  box(0.022, 0.022, 0.1, M(0xf2eee6), cig, 0, 0, -0.03);
  box(0.024, 0.024, 0.03, M(0xd08a4a), cig, 0, 0, 0.02);
  const cigTip = box(0.026, 0.026, 0.02, mat(null, { color: 0xff7a2a, emissive: 0xff5a10 }), cig, 0, 0, -0.085);
  // Joep's protein shaker
  const shaker = new THREE.Group(); shaker.position.set(0, -0.42, 0); arms[1].add(shaker); shaker.visible = false;
  box(0.08, 0.16, 0.08, M(0xf0f0ee), shaker, 0, 0, 0); box(0.085, 0.04, 0.085, M(0x2a2a2e), shaker, 0, 0.09, 0);

  // Owen's sketchbook and pencil, and his lump of clay
  const sketch = box(0.2, 0.02, 0.26, M(0xf4f0e6), arms[0], 0, -0.4, -0.05); sketch.visible = false;
  const pencil = box(0.02, 0.14, 0.02, M(0x2a2a2a), arms[1], 0, -0.42, -0.02); pencil.visible = false;
  const clay = box(0.13, 0.11, 0.12, M(0xa8a29a), torso, 0, 0.02, -0.3); clay.visible = false;
  // Joep's meal prep tub
  const tub = box(0.16, 0.06, 0.12, M(0xdfe6e8), arms[0], 0, -0.4, -0.04); tub.visible = false;
  // a guitar slung in front (Owen on the couch)
  const guitar = new THREE.Group(); guitar.position.set(0.04, 0.14, -0.17); guitar.rotation.z = 0.42; torso.add(guitar); guitar.visible = false;
  box(0.3, 0.24, 0.06, M(0x8a1616), guitar, 0, 0, 0);
  box(0.52, 0.05, 0.035, M(0x5a3a22), guitar, -0.4, 0.02, -0.01);
  box(0.12, 0.08, 0.035, M(0x1a1414), guitar, -0.7, 0.02, -0.01);
  box(0.16, 0.12, 0.01, M(0x1a1414), guitar, 0.03, -0.02, -0.035);
  // the big head
  const head = new THREE.Group(); head.position.y = th + 0.04; torso.add(head);
  const hairM = bald ? skinM : mat(null, { color: new THREE.Color(hair) });
  const longish = style === 'long' || style === 'bob';
  const faceTex = faceTexture({ skin, hair: bald ? skin : hair, beard: o.beard, glasses: o.glasses, long: longish || style === 'braids' });
  const faceM = new THREE.MeshLambertMaterial({ map: faceTex });
  // box faces: +x,-x,+y,-y,+z,-z  -> face looks toward -z (forward)
  box(0.42, 0.4, 0.4, [skinM, skinM, hairM, skinM, hairM, faceM], head, 0, 0.2, 0);
  // Sem's (brand new) flute, held sideways at the mouth
  const flute = box(0.42, 0.028, 0.028, mat(null, { color: 0xd6d8dc, emissive: 0x202020 }), head, 0.17, 0.1, -0.24); flute.visible = false;
  const hat = o.hat;
  if (style === 'buzz') box(0.43, 0.05, 0.41, hairM, head, 0, 0.4, 0.005);
  else if (style === 'afro') box(0.58, 0.28, 0.54, hairM, head, 0, 0.44, 0.03);
  else if (style === 'curly') { box(0.5, 0.16, 0.48, hairM, head, 0, 0.42, 0.02); box(0.48, 0.14, 0.1, hairM, head, 0, 0.3, 0.2); }
  else if (bald) { /* nothing on top: the shine says it all */ box(0.12, 0.012, 0.1, mat(null, { color: 0xffffff, emissive: 0x404040 }), head, -0.06, 0.402, -0.06); }
  else if (!hat || hat.type === 'cap') box(0.46, 0.1, 0.44, hairM, head, 0, 0.42, 0.01);
  if (style === 'braids') for (const s of [-1, 1]) { box(0.06, 0.06, 0.06, hairM, head, s * 0.24, 0.14, 0.02); for (let i = 0; i < 4; i++) box(0.075 - i * 0.008, 0.08, 0.075 - i * 0.008, hairM, head, s * 0.24, 0.06 - i * 0.085, 0.02); }
  if (o.chin) box(0.22, 0.1, 0.1, skinM, head, 0, 0.0, -0.17);
  if (o.earrings !== undefined) for (const s of [-1, 1]) box(0.03, 0.06, 0.03, mat(null, { color: o.earrings, emissive: 0x3a2a08 }), head, s * 0.225, 0.08, 0.02);
  if (style === 'long') { box(0.46, 0.5, 0.1, hairM, head, 0, 0.17, 0.2); for (const s of [-1, 1]) box(0.04, 0.38, 0.28, hairM, head, s * 0.225, 0.2, 0.06); }
  if (style === 'bob') { box(0.46, 0.3, 0.1, hairM, head, 0, 0.26, 0.2); for (const s of [-1, 1]) box(0.04, 0.26, 0.34, hairM, head, s * 0.225, 0.26, 0.03); }
  if (style === 'bun') box(0.17, 0.15, 0.17, hairM, head, 0, 0.5, 0.16);
  if (style === 'ponytail') { box(0.12, 0.12, 0.1, hairM, head, 0, 0.36, 0.24); box(0.1, 0.28, 0.08, hairM, head, 0, 0.18, 0.28); }
  if (style === 'slick') box(0.32, 0.07, 0.12, hairM, head, 0, 0.48, -0.15);
  if (o.cap) box(0.46, 0.08, 0.22, M(o.cap), head, 0, 0.42, -0.26);
  if (hat) {
    const hm = M(hat.color ?? 0x1a1a1a);
    if (hat.type === 'bucket') { box(0.47, 0.14, 0.45, hm, head, 0, 0.46, 0.01); box(0.6, 0.03, 0.58, hm, head, 0, 0.39, 0.01); }
    else if (hat.type === 'beanie') box(0.47, 0.17, 0.45, hm, head, 0, 0.45, 0.01);
    else if (hat.type === 'cap') { box(0.47, 0.11, 0.45, hm, head, 0, 0.43, 0.01); box(0.4, 0.03, 0.18, hm, head, 0, 0.4, -0.29); if (hat.logo !== undefined) box(0.12, 0.03, 0.01, M(hat.logo), head, 0, 0.46, -0.227); }
    else if (hat.type === 'cone') {   // a conical straw hat: wide brim, stepped up to a point, with a dark band
      const band = M(hat.band ?? 0x5a3a2a);
      box(0.78, 0.035, 0.74, band, head, 0, 0.4, 0.01); box(0.62, 0.05, 0.58, hm, head, 0, 0.44, 0.01);
      box(0.46, 0.05, 0.44, band, head, 0, 0.49, 0.01); box(0.32, 0.06, 0.3, hm, head, 0, 0.54, 0.01); box(0.14, 0.06, 0.14, band, head, 0, 0.6, 0.01);
    }
    else if (hat.type === 'chef') { box(0.44, 0.06, 0.42, hm, head, 0, 0.41, 0.01); box(0.4, 0.22, 0.38, hm, head, 0, 0.55, 0.01); }
  }

  // keychain: hangs from the right belt loop, swings like a pendulum (and jingles - see sfx.js)
  let chain = null;
  if (o.keychain) {
    const silver = mat(null, { color: 0xd6d8dc, emissive: 0x2a2a2a });
    const brass = mat(null, { color: 0xd8b24a, emissive: 0x2a2208 });
    chain = new THREE.Group(); chain.position.set(0.19, 0.03, 0.02); torso.add(chain);
    box(0.02, 0.2, 0.02, silver, chain, 0, -0.1, 0);                     // the chain
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.009, 4, 8), silver); ring.position.set(0, -0.215, 0); ring.rotation.y = Math.PI / 2; chain.add(ring);
    box(0.012, 0.075, 0.03, silver, chain, 0, -0.27, -0.012).rotation.x = 0.25;   // keys
    box(0.012, 0.065, 0.026, brass, chain, 0, -0.265, 0.016).rotation.x = -0.3;
    box(0.016, 0.04, 0.035, M(0xc8302f), chain, 0, -0.255, 0.0);                    // little red tag
  }

  // blob shadow
  const sh = new THREE.Mesh(new THREE.CircleGeometry(0.3, 8), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.012; root.add(sh);

  const api = { root, head, onStep: null, swing: 0, pose: 'stand', arms: 'none', sitH: 0.03, face: faceTex.image };
  api.cigTip = cigTip;
  let phase = 0, lastHalf = 0, t = 0;
  const seed = Math.random() * 10;
  // pendulum state for the keychain
  let ax = 0, vx = 0, az = 0, vz = 0;
  const lastPos = new THREE.Vector3(), vel = new THREE.Vector3(), lastVel = new THREE.Vector3();
  let lastYaw = 0;
  // pose targets (smoothed, so poses blend instead of snapping)
  const cur = { l0: 0, l1: 0, l0z: 0, l1z: 0, a0: 0, a1: 0, a0z: 0, a1z: 0, tx: 0, ty: 0, hx: 0, by: 0 };
  const tgt = { ...cur };
  api.animate = (dt, speed) => {
    t += dt;
    const sitting = api.pose === 'sit';
    const moving = speed > 0.05 && !sitting;
    phase += dt * (moving ? 4 + speed * 2.4 : 0);
    const amp = moving ? Math.min(0.9, 0.35 + speed * 0.14) : 0;
    const sw = Math.sin(phase) * amp;
    Object.assign(tgt, { l0: sw, l1: -sw, l0z: 0, l1z: 0, a0: -sw * 0.9, a1: sw * 0.9, a0z: 0, a1z: 0, tx: 0, ty: 0, hx: 0,
      by: moving ? Math.abs(Math.cos(phase)) * 0.05 : Math.sin(t * 1.7 + seed) * 0.008 });
    if (sitting) { tgt.l0 = tgt.l1 = 1.45; tgt.l0z = -0.06; tgt.l1z = 0.06; tgt.a0 = tgt.a1 = 0.35; tgt.by = api.sitH - (hipY - 0.52); }   // longer legs: sit down just as far
    const jit = (f, a = 0.07) => Math.sin(t * f + seed) * a;
    switch (api.arms) {
      case 'type': tgt.a0 = 1.05 + jit(23); tgt.a1 = 1.05 + jit(19, 0.06); tgt.a0z = 0.28; tgt.a1z = -0.28; tgt.tx = -0.06; break;
      case 'game': tgt.a0 = 1.0 + jit(31, 0.05); tgt.a1 = 1.0 + jit(27, 0.05); tgt.a0z = 0.42; tgt.a1z = -0.42; tgt.tx = -0.12 + jit(3, 0.04); tgt.hx = 0.1; break;
      case 'smoke': if (api.smokeUp) { tgt.a1 = 2.45; tgt.a1z = -0.62; tgt.hx = -0.08; } else { tgt.a1 = 0.55; tgt.a1z = -0.15; } tgt.a0 = 0.12; break;
      case 'guitar': tgt.a0 = 1.25; tgt.a0z = -0.55 + jit(2.1, 0.05); tgt.a1 = 0.75 + Math.sin(t * 11) * 0.14; tgt.a1z = -0.42; tgt.hx = 0.18; break;
      case 'shake': tgt.a1 = 1.35 + Math.sin(t * 22) * 0.25; tgt.a1z = -0.25; tgt.a0 = 0.2; break;
      case 'phone': tgt.a1 = 2.35; tgt.a1z = -0.32; tgt.a0 = moving ? tgt.a0 * 0.4 : 0.25; tgt.a0z = moving ? 0 : 0.35; break;
      case 'wipe': tgt.a1 = 1.25 + Math.sin(t * 6) * 0.28; tgt.a1z = -0.2 + Math.cos(t * 6) * 0.3; tgt.a0 = 0.5; tgt.tx = -0.22; tgt.hx = 0.25; break;
      case 'dap': tgt.a1 = 1.55; tgt.a1z = -0.12; tgt.tx = -0.05; break;
      case 'talk': tgt.a1 = 0.55 + Math.max(0, Math.sin(t * 4.2 + seed)) * 0.6; tgt.a0 = 0.3 + Math.max(0, Math.sin(t * 3.1)) * 0.35; tgt.a1z = -0.15; tgt.a0z = 0.12; break;
      case 'facepalm': tgt.a1 = 2.55; tgt.a1z = -0.55; tgt.hx = 0.35; tgt.tx = -0.1; break;
      case 'menace':   // the iconic pose: lean back, twist, one arm thrown over the head
        tgt.tx = 0.3; tgt.ty = 0.45; tgt.hx = -0.25; tgt.a1 = 2.95; tgt.a1z = -0.45; tgt.a0 = -0.35; tgt.a0z = 0.9;
        if (!sitting) { tgt.l0 = -0.35; tgt.l1 = 0.3; tgt.l1z = 0.15; } break;
      case 'flute': tgt.a0 = 1.55; tgt.a0z = 0.65; tgt.a1 = 1.6 + jit(9, 0.05); tgt.a1z = -0.15; tgt.hx = -0.08; break;
      case 'draw': tgt.a0 = 1.2; tgt.a0z = 0.35; tgt.a1 = 1.15 + Math.sin(t * 14) * 0.07; tgt.a1z = -0.32 + Math.cos(t * 9) * 0.07; tgt.hx = 0.3; break;
      case 'sculpt': tgt.a0 = 1.15 + Math.sin(t * 5) * 0.15; tgt.a1 = 1.15 - Math.sin(t * 5) * 0.15; tgt.a0z = 0.4; tgt.a1z = -0.4; tgt.hx = 0.3; break;
      case 'eat': tgt.a0 = 0.9; tgt.a0z = 0.15; tgt.a1 = 1.0 + Math.max(0, Math.sin(t * 2.6 + seed)) * 1.3; tgt.a1z = -0.3; tgt.hx = 0.12; break;
      case 'feetup':   // lean back, hands behind the head, feet up on the desk
        tgt.tx = 0.32; tgt.hx = -0.1; tgt.a0 = tgt.a1 = 2.75; tgt.a0z = 0.8; tgt.a1z = -0.8; if (sitting) { tgt.l0 = tgt.l1 = 1.95; } break;
      case 'handstand': tgt.a0 = tgt.a1 = Math.PI; tgt.a0z = 0.1; tgt.a1z = -0.1; tgt.l0 = 0.25 + jit(1.1, 0.06); tgt.l1 = -0.25; tgt.by = 0; break;
      case 'yoga':     // tree pose
        tgt.a0 = tgt.a1 = 3.05; tgt.a0z = 0.12; tgt.a1z = -0.12; tgt.l0 = 0; tgt.l1 = 0.6; tgt.l1z = 1.0; tgt.by = 0.02 + jit(1.3, 0.01); break;
      default: break;
    }
    flute.visible = api.arms === 'flute'; tub.visible = api.arms === 'eat';
    sketch.visible = pencil.visible = api.arms === 'draw'; clay.visible = api.arms === 'sculpt';
    phone.visible = api.arms === 'phone'; cig.visible = api.arms === 'smoke'; guitar.visible = api.arms === 'guitar'; shaker.visible = api.arms === 'shake'; cloth.visible = api.arms === 'wipe'; pad.visible = api.arms === 'game';
    const k = moving && api.arms === 'none' ? 1 : 1 - Math.exp(-dt * 12);
    for (const key in cur) cur[key] += (tgt[key] - cur[key]) * (moving && /^(l0|l1|a0|a1|by)$/.test(key) && api.arms === 'none' ? 1 : k);
    legs[0].rotation.x = cur.l0; legs[1].rotation.x = cur.l1; legs[0].rotation.z = cur.l0z; legs[1].rotation.z = cur.l1z;
    arms[0].rotation.x = cur.a0; arms[1].rotation.x = cur.a1; arms[0].rotation.z = cur.a0z; arms[1].rotation.z = cur.a1z;
    torso.rotation.x = cur.tx; torso.rotation.y = cur.ty; head.rotation.x = cur.hx;
    const hs = api.arms === 'handstand';   // upside down on her hands, feet in the air
    body.rotation.z = hs ? Math.PI : 0; body.position.y = cur.by + (hs ? 1.38 + jit(1.7, 0.015) : 0);
    // one footstep per half stride
    const half = Math.floor(phase / Math.PI);
    if (moving && half !== lastHalf && api.onStep) api.onStep(speed > 3.2);
    lastHalf = half;

    if (chain && dt > 0) {
      // accelerations in the character's local frame push the keys around
      vel.copy(root.position).sub(lastPos).divideScalar(dt); lastPos.copy(root.position);
      const acc = vel.clone().sub(lastVel).divideScalar(dt); lastVel.copy(vel);
      const yaw = root.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw);
      const fwdAcc = -(acc.x * -s + acc.z * -c), sideAcc = acc.x * c - acc.z * s;
      const turn = Math.atan2(Math.sin(yaw - lastYaw), Math.cos(yaw - lastYaw)) / dt; lastYaw = yaw;
      const g = 9.8 / 0.25, damp = 3.2;
      const hip = moving ? Math.cos(phase) * speed * 1.6 : 0;          // hip bounce kicks the keys every step
      vx += (-g * Math.sin(ax) - damp * vx - fwdAcc * 0.45 / 0.25 + hip) * dt; ax += vx * dt;
      vz += (-g * Math.sin(az) - damp * vz + sideAcc * 0.45 / 0.25 + turn * 1.2 + (moving ? Math.sin(phase) * speed * 1.1 : 0)) * dt; az += vz * dt;
      ax = Math.max(-1.1, Math.min(1.1, ax)); az = Math.max(-1.0, Math.min(1.0, az));
      chain.rotation.x = ax; chain.rotation.z = az;
      api.swing = Math.min(1, Math.hypot(vx, vz) / 6);
    }
  };
  return api;
}
