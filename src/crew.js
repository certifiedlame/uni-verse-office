// The Uni_Verse crew: everyone at their own desk, with their own little routines.
//
// - Seats come from the seating plan. People without a desk just turn up every now and then.
// - Everybody walks a small waypoint graph (doorways in the party wall, aisles between the pods).
// - Schedules read the in-game clock (so the TIME slider moves people in and out of the office).
// - Mostly they work; now and then they wander off for a coffee or a chat (speech bubbles).
// - Daan daps you up. Kiara keeps the kitchen spotless. Owen can be challenged to Smash (strike a pose).
//
// Looks are placeholders: tweak the `look` of anyone below (see avatar.js for the options).
import * as THREE from 'three';
import { buildAvatar } from './avatar.js';
import { buildDog } from './dog.js';

const PI = Math.PI;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.random() * a.length | 0];
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
function weekKey(d) { const t = new Date(d); t.setHours(0, 0, 0, 0); t.setDate(t.getDate() - ((t.getDay() + 6) % 7)); return dayKey(t); }
const hours = (d) => d.getHours() + d.getMinutes() / 60;

// ------------------------------------------------------------ walkable graph
const NODES = {
  // workfloor (296)
  wf0: [-5.25, -0.95], wl_a: [-5.25, -4.45], wa: [-2.6, -4.45], wl_b: [-5.25, -9.5], wb: [-2.6, -9.5],
  wc1: [-2.6, -12.6], wc2: [-2.6, -16.8], wc3: [-2.7, -18.9], wc4: [-2.7, -20.4],
  // doorways in the party wall
  dl: [0, -4.45], dk: [0, -10.1], dd: [0, -16.8],
  // the 297 hall: lounge, kitchen, dining
  h_in: [3.6, -1.2], h_sofa: [2.95, -3.0], h_ld: [0.9, -4.45], h_a: [1.45, -8.6], dk_h: [0.75, -10.1], h_b: [1.45, -10.1],
  h_c: [1.45, -14.6], h_kt: [5.3, -9.0], h_cof: [5.3, -11.0], h_ks: [5.3, -14.0], h_d: [0.8, -15.3], dd_h: [0.75, -16.8], h_e: [1.15, -18.7],
  // meeting room
  m_door: [1.65, -19.5], m_a: [1.5, -20.2], m_b: [6.1, -20.2],
};
const EDGES = [
  ['wf0', 'wl_a'], ['wl_a', 'wa'], ['wa', 'dl'], ['wl_a', 'wl_b'], ['wl_b', 'wb'], ['wb', 'dk'], ['wb', 'wc1'], ['wc1', 'wc2'], ['wc2', 'dd'], ['wc2', 'wc3'], ['wc3', 'wc4'],
  ['dl', 'h_ld'], ['dk', 'dk_h'], ['dd', 'dd_h'],
  ['h_in', 'h_ld'], ['h_in', 'h_sofa'], ['h_sofa', 'h_ld'], ['h_ld', 'h_a'], ['h_a', 'h_b'], ['h_a', 'h_kt'], ['h_b', 'dk_h'], ['h_b', 'h_c'],
  ['h_kt', 'h_cof'], ['h_cof', 'h_ks'], ['h_c', 'h_d'], ['h_d', 'dd_h'], ['h_d', 'h_e'], ['h_e', 'm_door'], ['m_door', 'm_a'], ['m_a', 'm_b'],
];
const ADJ = {};
for (const [a, b] of EDGES) { (ADJ[a] ||= []).push(b); (ADJ[b] ||= []).push(a); }

// ------------------------------------------------------------ seats (x, z, facing yaw, approach via the lane behind the chair)
const L = -5.4375, R = -4.0125;
function podSeat(x, z, yaw, aisleX) {
  const lane = z + Math.cos(yaw) * 0.35;   // a step behind the chair
  return { x, z, yaw, sit: true, sitH: 0.06, via: [[aisleX, lane], [x, lane]] };
}
const back = (x, z) => podSeat(x, z, PI, -2.6), front = (x, z) => podSeat(x, z, 0, -2.6);
const backF = (x, z) => podSeat(x, z, PI, -5.25), frontF = (x, z) => podSeat(x, z, 0, -5.25);
const SEATS = {
  enzo: back(L, -20.18), daan: back(R, -20.18), bente: front(L, -18.02), samira: front(R, -18.02),
  yana: back(L, -17.38), owen: back(R, -17.38), erifili: front(L, -15.22), geri: front(R, -15.22),
  sem: back(L, -13.68), kris: back(R, -13.68), joe: front(R, -11.52),          // (front-left of pod 3 is Dom's own seat)
  perre: { x: -1.35, z: -21.6, yaw: PI, sit: true, sitH: 0.06, via: [[-2.6, -21.6]] },
  jip: { x: -1.35, z: -19.35, yaw: 0, sit: true, sitH: 0.06, via: [[-2.7, -19.3]] },
  sjoerd: { x: -1.35, z: -12.85, yaw: -PI / 2, sit: true, sitH: 0.06, via: [[-2.6, -12.85]] },
  luka: backF(-3.4625, -7.33), tom: backF(-1.3875, -7.33), rob: frontF(-3.4625, -5.17), rein: frontF(-1.3875, -5.17),
  denise: backF(-3.8125, -3.73), quirine: backF(-1.6375, -3.73), aurelion: frontF(-3.8125, -1.57), joep: frontF(-1.6375, -1.57),
};
const DOOR = { x: 3.6, z: -0.6, yaw: 0 };
const COFFEE = { x: 5.25, z: -11.0, yaw: -PI / 2 };
const SOFA_OWEN = { x: 3.78, z: -6.5, yaw: PI / 2, sit: true, sitH: 0.17, via: [[2.95, -6.0]] };
export const SOFA_DOM = { x: 3.78, z: -5.55, yaw: PI / 2, sitH: 0.17, standX: 2.95, standZ: -5.6 };
const YOGA = { x: 1.15, z: -6.25, yaw: -PI / 2 };
const CLEAN = [
  { x: 4.85, z: -10.8, yaw: PI / 2 }, { x: 4.85, z: -12.8, yaw: PI / 2 }, { x: 3.75, z: -13.95, yaw: PI },
  { x: 5.8, z: -9.3, yaw: -PI / 2 }, { x: 5.8, z: -12.4, yaw: -PI / 2 }, { x: 5.8, z: -11.0, yaw: -PI / 2 },
];
const WANDER = [
  { x: -1.15, z: -18.2, yaw: -PI / 2 },   // checking out the jukebox
  { x: 4.85, z: -11.6, yaw: PI / 2 },     // leaning on the island
  { x: 5.2, z: -8.6, yaw: -PI / 2 },      // raiding the fridge
  { x: 1.2, z: -12.2, yaw: -PI / 2 },     // at the island stools
  { x: 2.2, z: -2.2, yaw: 0 },            // lounge
  { x: 1.35, z: -15.0, yaw: 0 },          // dining table
];
const MEET_A = { x: 1.6, z: -20.25, yaw: -PI / 2 }, MEET_B = { x: 6.0, z: -20.25, yaw: PI / 2 };

// ------------------------------------------------------------ what people say
const CHAT = ['Coffee?', 'Did it render?', 'Lunch at 12:30?', 'Right?', 'Nice work!', 'Wait, show me that', 'Send me the file?',
  'Is it Friday yet?', 'Drinks later?', 'Same, honestly.', 'Haha no way', 'Who broke the build?', 'Looks sick!', 'One more tweak...', 'True.', 'Really?', 'Nice nice nice'];
const DEBATE = ['Hot take:', 'No no, hear me out', "That's not true!", 'Okay but aesthetically?', 'Agree to disagree.', 'Source??', 'Wrong. Next.', 'Fair point...', 'Hmm. Debatable.', 'Literally no.', 'Name ONE example.'];
const CALL = ['Yes... yes...', 'Love that.', "Let's circle back.", "You're on mute!", 'Super, super nice.', "We'll send the deck.", 'Can you see my screen?', 'Totally, totally.'];
const DAP = ['Ayyy!', 'Dommm!', 'My guy!'];
const CLEANING = ['Who left this mug?', 'Lunch at 12:30!', 'Mind the wet floor!', 'Soup of the day: surprise', 'Squeaky clean.'];
const YOGA_LINES = ['Breathe in...', '...and out.', 'Hold it...', 'Namaste.'];
const SMASH_LINES = ['I dont remember this one', 'As IF dude', 'This is actually my worst guy', 'oh fuck this'];   // (Owen, verbatim)
const GENERIC = ["Hey, what's up?"];   // anyone without their own script

// ------------------------------------------------------------ the crew
// m: 1 = he, 0 = she, null = not specified (Luka)
const S = (skin) => skin;
const CREW = [
  { id: 'daan', name: 'Daan', m: 1, role: 'boss', look: { skin: S('#e6b48e'), hair: '#5a3822', hairStyle: 'slick', glasses: 'shades', jacket: 0x23314f, shirt: 0xf2f2f0, pants: 0x2a2c33, shoes: 0x5a3a24 },
    lines: ["Ayyy! What's up, my guy?"] },
  { id: 'perre', name: 'Perre', m: 1, role: 'perre', look: { skin: S('#d9a47e'), hair: '#2a1d15', hairStyle: 'slick', jacket: 0xb8875a, shirt: 0x111111, pants: 0xe6dcc6, shoes: 0xf4f4f4, glasses: 'shades' } },
  { id: 'bente', name: 'Bente', m: 0, look: { skin: S('#eebd9c'), hair: '#d2b48a', hairStyle: 'long', shirt: 0xe8d6c8, pants: 0x2f3a55, slim: true } },
  { id: 'samira', name: 'Samira', m: 0, look: { skin: S('#eab092'), hair: '#5a3a26', hairStyle: 'long', hat: { type: 'cap', color: 0x6e6c62 }, shirt: 0x24242c, pants: 0x22252b, slim: true } },
  { id: 'jip', name: 'Jip', m: 0, look: { skin: S('#eebc98'), hair: '#6b3f26', hairStyle: 'bob', shirt: 0x6c8f6a, pants: 0x2a2a2e, glasses: true, slim: true } },
  { id: 'yana', name: 'Yana', m: 0, role: 'yana', look: { skin: S('#f0c8a8'), hair: '#4a3020', hairStyle: 'bun', shirt: 0x151515, accent: 0x9dff3a, pants: 0x6b6f72, shoes: 0x111111, slim: true } },
  { id: 'rein', name: 'Rein', m: 1, look: { skin: S('#eab896'), hair: '#8a6a45', shirt: 0x3b5b7a, pants: 0x30333a, beard: '#7a5a3a' } },
  { id: 'tom', name: 'Tom', m: 1, look: { skin: S('#c98a5e'), hair: '#3a2418', hat: { type: 'cap', color: 0x7a5a3c }, glasses: 'shades', beard: '#5a3420', shirt: 0xf2f0ea, pants: 0x2a2f38 } },
  { id: 'rob', name: 'Rob', m: 1, look: { skin: S('#dfa985'), hair: '#5a4030', hairStyle: 'curly', shirt: 0x2e5e4e, pants: 0x2b2b30, glasses: true } },
  { id: 'sjoerd', name: 'Sjoerd', m: 1, look: { skin: S('#f0c09c'), hair: '#c49a5a', shirt: 0xf0eee8, pants: 0x34404e, beard: '#b08850' } },
  { id: 'erifili', name: 'Erifili', m: 0, look: { skin: S('#d8a27c'), hair: '#20150f', hairStyle: 'long', shirt: 0x7a4a8a, pants: 0x1f1f24, slim: true } },
  { id: 'sem', name: 'Sem', m: 1, role: 'drifter', look: { skin: S('#e6b18c'), hair: '#3a2818', hat: { type: 'beanie', color: 0xd46a2a }, shirt: 0x3a3a3a, pants: 0x2f3d2f } },
  { id: 'geri', name: 'Geri', m: 1, look: { skin: S('#e6bfa2'), hair: '#2e1d16', hairStyle: 'long', shirt: 0x6e7c8c, pants: 0x2a2c33, beard: '#3a2a1c' } },
  { id: 'joep', name: 'Joep', m: 1, look: { skin: S('#e2b49a'), hair: '#2a1d16', hairStyle: 'buzz', beard: '#6a5446', shirt: 0xeeeee8, pants: 0x2a2d35, tall: true, buff: true } },
  { id: 'aurelion', name: 'Aurelion', m: 1, look: { skin: S('#a8724e'), hair: '#141010', hairStyle: 'bun', shirt: 0x222226, pants: 0x3a3a40 } },
  { id: 'quirine', name: 'Quirine', m: 0, look: { skin: S('#f3c9a8'), hair: '#d8b070', hairStyle: 'ponytail', shirt: 0xf0d0d8, pants: 0x3a4a6a, slim: true } },
  { id: 'denise', name: 'Denise', m: 0, look: { skin: S('#e9b796'), hair: '#3a2418', hairStyle: 'bob', shirt: 0x3a6e8a, pants: 0x26262b, glasses: true, slim: true } },
  { id: 'liselot', name: 'Liselot', m: 0, role: 'yoga', look: { skin: S('#efc3a0'), hair: '#b8864e', hairStyle: 'bun', shirt: 0x9cb59a, pants: 0x1c1c1e, shoes: 0xd0d0d0, slim: true } },
  { id: 'enzo', name: 'Enzo', m: 1, look: { skin: S('#eab89a'), hair: '#4a2e1c', hairStyle: 'curly', glasses: true, beard: '#6a3a22', shirt: 0x3d4a63, pants: 0x2a2a30 } },
  { id: 'owen', name: 'Owen', m: 1, role: 'owen', look: { skin: S('#ecb994'), hair: '#5a3e2a', shirt: 0x2d3540, pants: 0x22252a, shoes: 0xeeeeee } },
  { id: 'kiara', name: 'Kiara', m: 0, role: 'chef', look: { skin: S('#c48a62'), hair: '#2a1a12', hairStyle: 'ponytail', hat: { type: 'chef', color: 0xf8f8f8 }, shirt: 0xf4f4f0, apron: 0x2a2a2a, pants: 0x2a2a2a, shoes: 0x1a1a1a } },
  { id: 'kris', name: 'Kris', m: 1, look: { skin: S('#f1c6a2'), hair: '#e0c080', shirt: 0x5a5ab0, pants: 0x2b2b33 } },
  { id: 'joe', name: 'Joe', m: 1, look: { skin: S('#7a4e34'), hair: '#2a2a2a', hairStyle: 'afro', shirt: 0xf2f2f2, pants: 0x2a3040 } },
  { id: 'luka', name: 'Luka', m: null, look: { skin: S('#e4b08a'), hair: '#3a2a20', hairStyle: 'curly', shirt: 0x6a7a5a, pants: 0x2d2d32 } },
];

// ------------------------------------------------------------ the LED ticker: random things people in the office say
const TICKER = [[null, CHAT], [null, CHAT], ['perre', DEBATE], ['daan', CALL], ['daan', DAP], ['daan', ["Ayyy! What's up, my guy?"]],
  ['kiara', CLEANING], ['liselot', YOGA_LINES], ['owen', SMASH_LINES]];
export function tickerLine() {
  const [id, lines] = pick(TICKER), def = id ? CREW.find((d) => d.id === id) : pick(CREW);
  return `${def.name.toUpperCase()}: ${pick(lines)}`;
}

// ------------------------------------------------------------ schedules (in-game clock)
// ALL_IN: for now everybody is at the studio all the time and stays close to their own desk (schedules below are ignored)
export const ALL_IN = true;
function scheduleFor(def) {
  const id = def.id;
  if (ALL_IN) return () => true;
  switch (id) {
    case 'daan': return (d) => {     // in the morning, off to a meeting around two, back at five... for twenty minutes
      const h = hours(d), r1 = hash(dayKey(d) + 'd1'), r2 = hash(dayKey(d) + 'd2');
      return (h >= 9 && h < 13.75 + r1 * 0.5) || (h >= 17 + r2 * 0.1 && h < 17.33 + r2 * 0.1);
    };
    case 'perre': return (d) => { const h = hours(d), r = hash(dayKey(d) + 'p'); return h >= 11.85 + r * 0.4 && h < 15.8 + r * 0.4; };
    case 'yana': return (d) => {      // two days a week, between Tuesday and Friday - mostly Wednesday and Thursday
      const r = hash(weekKey(d) + 'yana');
      const pairs = [[3, 4, 0.45], [2, 3, 0.15], [4, 5, 0.15], [2, 4, 0.1], [3, 5, 0.1], [2, 5, 0.05]];
      let acc = 0, days = pairs[0];
      for (const p of pairs) { acc += p[2]; if (r < acc) { days = p; break; } }
      return d.getDay() === days[0] || d.getDay() === days[1];
    };
    case 'liselot': return (d) => {   // yoga on Wednesday or Thursday, 8:00 - 9:30, sometimes sticks around for a coffee
      const day = hash(weekKey(d) + 'lis') < 0.5 ? 3 : 4;
      const h = hours(d), coffee = hash(dayKey(d) + 'lisc') < 0.55 ? 0.4 : 0;
      return d.getDay() === day && h >= 8 && h < 9.5 + coffee;
    };
    case 'sem': return (d) => hash(dayKey(d) + 'sem' + Math.floor(hours(d) / 2)) < 0.38;   // pops in now and then
    default: return () => true;   // for now: always in (proper hours come later)
  }
}

// ------------------------------------------------------------
export function createCrew({ scene, world, WORKERS, hooks = {} }) {
  const colliders = world.colliders;
  // --- straight-line check against the collision boxes (ignores boxes the endpoints sit in, e.g. a sofa seat)
  function segClear(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az;
    for (const c of colliders) {
      const minX = c.minX + 0.06, maxX = c.maxX - 0.06, minZ = c.minZ + 0.06, maxZ = c.maxZ - 0.06;
      if (minX >= maxX || minZ >= maxZ) continue;
      const inA = ax > minX && ax < maxX && az > minZ && az < maxZ, inB = bx > minX && bx < maxX && bz > minZ && bz < maxZ;
      if (inA || inB) continue;
      let t0 = 0, t1 = 1;
      const slab = (p, d, lo, hi) => {
        if (Math.abs(d) < 1e-9) return p > lo && p < hi;
        let a = (lo - p) / d, b = (hi - p) / d; if (a > b) [a, b] = [b, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, b); return t0 < t1;
      };
      if (slab(ax, dx, minX, maxX) && slab(az, dz, minZ, maxZ)) return false;
    }
    return true;
  }
  function nearestNode(x, z) {
    const list = Object.keys(NODES).map((k) => [k, Math.hypot(NODES[k][0] - x, NODES[k][1] - z)]).sort((a, b) => a[1] - b[1]);
    for (const [k] of list) if (segClear(x, z, NODES[k][0], NODES[k][1])) return k;
    return list[0][0];
  }
  // points between a and b (b itself not included)
  function route(ax, az, bx, bz) {
    if (segClear(ax, az, bx, bz) && Math.hypot(bx - ax, bz - az) < 7) return [];
    const s = nearestNode(ax, az), g = nearestNode(bx, bz);
    const dist = { [s]: 0 }, prev = {}, open = new Set([s]);
    while (open.size) {
      let u = null; for (const n of open) if (u === null || dist[n] < dist[u]) u = n;
      open.delete(u); if (u === g) break;
      for (const v of ADJ[u] || []) {
        const nd = dist[u] + Math.hypot(NODES[u][0] - NODES[v][0], NODES[u][1] - NODES[v][1]);
        if (dist[v] === undefined || nd < dist[v]) { dist[v] = nd; prev[v] = u; open.add(v); }
      }
    }
    const path = []; let n = g; while (n !== undefined) { path.unshift(NODES[n]); n = prev[n]; }
    // cut corners: drop leading/trailing nodes we can see past
    while (path.length > 1 && segClear(ax, az, path[1][0], path[1][1])) path.shift();
    while (path.length > 1 && segClear(path[path.length - 2][0], path[path.length - 2][1], bx, bz)) path.pop();
    if (path.length === 1 && segClear(ax, az, bx, bz)) path.pop();
    return path.map((p) => [p[0], p[1]]);
  }

  // --- speech bubbles (pixel-styled DOM labels that follow the head)
  const bubbleLayer = document.getElementById('bubbles');
  function makeBubble() { const el = document.createElement('div'); el.className = 'bubble'; el.style.display = 'none'; bubbleLayer.appendChild(el); return el; }

  // --- build everyone
  const npcs = [];
  const byId = {};
  for (const def of CREW) {
    const av = buildAvatar({ ...def.look, shadow: false });
    const s = def.m === 1 ? 1.0 : def.m === 0 ? 0.95 : 0.97;
    av.root.scale.setScalar(s * (0.98 + hash(def.id) * 0.05));
    av.root.visible = false; scene.add(av.root);
    const home = def.role === 'chef' ? { ...CLEAN[0] } : def.role === 'yoga' ? YOGA : SEATS[def.id] ?? COFFEE;
    const n = { def, id: def.id, name: def.name, av, x: DOOR.x, z: DOOR.z, yaw: 0, speed: 0, here: false, leaving: false, plan: [], step: null, t: 0,
      at: null, home, sched: scheduleFor(def), work: { x: home.x, z: home.z, active: false }, bubble: makeBubble(), sayT: 0, armsO: null, armsOT: 0, held: 0, faceT: 0, busy: false };
    WORKERS.push(n.work);
    // Yana works on her own laptop (her office PC stays off)
    if (def.role === 'yana') {
      const lap = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.02, 0.24), new THREE.MeshLambertMaterial({ color: 0xbfc3c8 }));
      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.23, 0.015), new THREE.MeshLambertMaterial({ color: 0xbfc3c8 }));
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.19), new THREE.MeshBasicMaterial({ color: 0x9dd8ff }));
      lid.position.set(0, 0.11, -0.12); lid.rotation.x = -0.25; scr.position.set(0, 0.11, -0.108); scr.rotation.x = -0.25;
      lap.add(base, lid, scr); lap.visible = false; scene.add(lap);
      n.laptop = lap; n.laptopScr = scr.material;
    }
    npcs.push(n); byId[def.id] = n;
  }

  // --- plan helpers
  const facing = (yaw) => [-Math.sin(yaw), -Math.cos(yaw)];
  function goTo(n, spot, o = {}) {
    const pts = [];
    let sx = n.x, sz = n.z;
    if (n.at && n.at.via) for (const p of [...n.at.via].reverse()) { pts.push(p); [sx, sz] = p; }
    const entry = spot.via ? spot.via[0] : [spot.x, spot.z];
    pts.push(...route(sx, sz, entry[0], entry[1]), entry);
    if (spot.via) pts.push(...spot.via.slice(1), [spot.x, spot.z]);
    return { go: pts, spot, arms: o.arms, speed: o.speed };
  }
  const stay = (spot, dur, o = {}) => ({ wait: dur, at: spot, pose: spot?.sit ? 'sit' : 'stand', ...o });
  function say(n, text, dur = 2.8) { n.bubble.textContent = text; n.sayT = dur; }
  function interrupt(n, step) {
    if (n.step) { if (n.step.wait !== undefined) n.step.wait = Math.max(0.5, n.step.wait - n.t); n.plan.unshift(n.step); }
    n.plan.unshift(step); n.step = null;
  }
  const seated = (n) => n.step && n.step.wait !== undefined && n.step.at === n.home && n.home.sit;
  const present = () => npcs.filter((m) => m.here && !m.leaving);

  // --- decide what to do next (called when someone runs out of plan)
  function think(n, now) {
    const role = n.def.role;
    const atHome = n.at === n.home;
    if (role === 'chef') {
      const spot = pick(CLEAN.filter((c) => c !== n.at));
      if (Math.random() < 0.18) { n.plan.push(goTo(n, COFFEE), stay(COFFEE, rnd(5, 9), { arms: 'none', start: () => say(n, pick(['Coffee, anyone?', 'Break time.', 'Mmm.'])) })); return; }
      n.plan.push(goTo(n, spot), stay(spot, rnd(7, 15), { arms: 'wipe', tick: (dt) => { if (Math.random() < dt * 0.06) say(n, pick(CLEANING)); } }));
      return;
    }
    if (role === 'yoga') {
      const h = hours(now);
      if (h < 9.5 || ALL_IN) {
        if (!atHome) { n.plan.push(goTo(n, YOGA)); return; }
        n.plan.push(stay(YOGA, rnd(6, 10), { arms: Math.random() < 0.6 ? 'yoga' : 'none', start: () => say(n, pick(YOGA_LINES)) }));
      } else n.plan.push(goTo(n, COFFEE), stay(COFFEE, rnd(20, 40), { arms: 'talk', tick: (dt) => { if (Math.random() < dt * 0.15) say(n, pick(['Coffee is life.', 'Same time next week!', 'So cozy!', 'Namaste!'])); } }));
      return;
    }
    if (!atHome) { n.plan.push(goTo(n, n.home), stay(n.home, rnd(20, 60), { arms: 'type', work: role !== 'yana' })); return; }
    const r = Math.random();
    if (ALL_IN) {                               // stay at the desk; now and then a quick word with a desk neighbour
      if (role === 'perre' && r < 0.4) {
        const t = present().filter((m) => ['jip', 'bente', 'samira'].includes(m.id) && seated(m) && !m.busy);
        if (t.length) { chatWith(n, pick(t), DEBATE, rnd(10, 18)); return; }
      }
      if (r < 0.15) {
        const t = present().filter((m) => m !== n && seated(m) && !m.busy && m.home.via && Math.hypot(m.x - n.x, m.z - n.z) < 4.5);
        if (t.length) { chatWith(n, pick(t), CHAT, rnd(6, 11)); return; }
      }
      n.plan.push(stay(n.home, rnd(25, 70), { arms: 'type', work: role !== 'yana' }));
      return;
    }
    if (role === 'boss' && r < 0.6) {           // on a call, pacing the meeting room
      const legs = 2 + (Math.random() * 4 | 0);
      n.plan.push(goTo(n, MEET_A, { arms: 'phone' }));
      for (let i = 0; i < legs; i++) {
        const tgt = i % 2 ? MEET_A : MEET_B;
        n.plan.push({ go: [[tgt.x, tgt.z]], spot: tgt, arms: 'phone', speed: 0.9, start: () => { if (Math.random() < 0.7) say(n, pick(CALL)); } });
        n.plan.push(stay(tgt, rnd(1.5, 4), { arms: 'phone', start: () => say(n, pick(CALL)) }));
      }
      n.plan.push(goTo(n, n.home), stay(n.home, rnd(15, 40), { arms: 'type', work: true }));
      return;
    }
    if (role === 'perre' && r < 0.6) {          // a debate with Jip, Bente or Samira
      const t = present().filter((m) => ['jip', 'bente', 'samira'].includes(m.id) && seated(m) && !m.busy);
      if (t.length) { chatWith(n, pick(t), DEBATE, rnd(12, 22)); return; }
    }
    if (r < (role === 'perre' ? 0.75 : 0.22)) {   // chit-chat
      const t = present().filter((m) => m !== n && seated(m) && !m.busy && m.home.via && Math.hypot(m.x - n.x, m.z - n.z) < 14);
      if (t.length) { chatWith(n, pick(t), CHAT, rnd(7, 14)); return; }
    }
    if (r < 0.4) { n.plan.push(goTo(n, COFFEE), stay(COFFEE, rnd(5, 10), { start: () => say(n, pick(['Coffee!', 'Need. Coffee.', 'Another one...', 'Is there oat milk?'])) })); return; }
    if (r < 0.5) { const w = pick(WANDER); n.plan.push(goTo(n, w, { speed: role === 'perre' ? 1.5 : undefined }), stay(w, rnd(4, 9))); return; }
    n.plan.push(stay(n.home, rnd(25, 80) * (role === 'perre' ? 0.4 : 1), { arms: 'type', work: role !== 'yana' }));
  }
  function chatWith(n, m, lines, dur) {
    const v = m.home.via, lane = v[v.length - 1];
    const side = Math.sign(v[0][0] - lane[0]) || 1;
    const spot = { x: lane[0] + side * 0.5, z: lane[1], yaw: Math.atan2(-(m.x - lane[0] - side * 0.5), -(m.z - lane[1])), via: v.length > 1 ? [v[0]] : undefined };
    m.busy = true;
    let turn = 0, next = 0.4;
    n.plan.push(goTo(n, spot));
    n.plan.push(stay(spot, dur, {
      arms: 'talk',
      start: () => { m.held = dur + 1; },
      tick: (dt, t) => {
        if (t >= next) { next = t + rnd(1.8, 2.8); const who = turn++ % 2 ? m : n; say(who, pick(lines), 2.4); }
        m.armsO = 'talk'; m.armsOT = 0.3;
      },
      end: () => { m.busy = false; m.held = 0; },
    }));
  }

  // --- Frietje, Rein's windhond. Very anxious: she always slinks away from you - unless she's in her bed.
  const BED = { x: -0.8, z: -8.6 }, BED_VIA = [-1.5, -8.6];
  const dogAv = buildDog({ coat: 0xe2dfd6, white: 0xf6f4ee, patch: 0x9a948a });   // white with grey ticking (see her portrait)
  dogAv.root.visible = false; scene.add(dogAv.root);
  const dog = { av: dogAv, x: BED.x, z: BED.z, yaw: 0.8, yawT: 0.8, speed: 0, here: false, state: 'bed', path: [], goSpeed: 1, t: 0, calm: 0, rethink: 0, inBed: false, repath: 0 };
  const inRooms = (x, z) => (x > -6.0 && x < -0.35 && z > -21.8 && z < -0.75) || (x > 0.35 && x < 6.5 && z > -19.3 && z < -0.75);
  const freeSpot = (x, z) => inRooms(x, z) && !colliders.some((c) => x > c.minX - 0.18 && x < c.maxX + 0.18 && z > c.minZ - 0.18 && z < c.maxZ + 0.18);
  function dogTo(x, z, speed, state) { dog.path = [...route(dog.x, dog.z, x, z), [x, z]]; dog.goSpeed = speed; dog.state = state; dog.inBed = false; }
  function dogToBed() { dog.path = [...route(dog.x, dog.z, BED_VIA[0], BED_VIA[1]), BED_VIA, [BED.x, BED.z]]; dog.goSpeed = 1.15; dog.state = 'tobed'; dog.inBed = false; }
  function dogWander() {
    for (let i = 0; i < 20; i++) {
      const x = BED.x + rnd(-4.5, 2), z = BED.z + rnd(-4, 4);
      if (freeSpot(x, z)) { dogTo(x, z, 1.0, 'wander'); return; }
    }
    dogToBed();
  }
  function dogFlee(P) {        // dash to the spot furthest from Dominic that she can reach in a straight line
    let best = null, bs = -1e9;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * PI * 2;
      for (const r of [1.6, 2.6, 3.6]) {
        const x = dog.x + Math.cos(a) * r, z = dog.z + Math.sin(a) * r;
        if (!freeSpot(x, z) || !segClear(dog.x, dog.z, x, z)) continue;
        // never run past him: penalise paths that come close to Dominic
        const vx = x - dog.x, vz = z - dog.z, u = Math.max(0, Math.min(1, ((P.x - dog.x) * vx + (P.z - dog.z) * vz) / (vx * vx + vz * vz)));
        const pass = Math.hypot(dog.x + vx * u - P.x, dog.z + vz * u - P.z);
        const s = Math.hypot(x - P.x, z - P.z) * 1.5 - r * 0.15 - (pass < 1.0 ? 8 : 0) + Math.random() * 0.3;
        if (s > bs) { bs = s; best = [x, z]; }
      }
    }
    if (best) { dog.path = [best]; dog.goSpeed = 4.6; dog.state = 'flee'; dog.inBed = false; dog.calm = 0; }
  }
  function dogArrive(instant) {
    dog.here = true; dogAv.root.visible = true; dog.path = [];
    if (instant) { dog.x = BED.x; dog.z = BED.z; dog.state = 'bed'; dog.inBed = true; dog.t = rnd(5, 60); dog.yaw = dog.yawT = 0.8; }
    else { dog.x = DOOR.x + 0.45; dog.z = DOOR.z; dog.state = 'follow'; dog.inBed = false; }
  }
  function dogUpdate(dt, P, playing) {
    const rein = byId.rein;
    if (!dog.here) return;
    if (!rein.here) { dog.here = false; dogAv.root.visible = false; return; }
    const dx = P.x - dog.x, dz = P.z - dog.z, dD = Math.hypot(dx, dz);
    dog.rethink -= dt; dog.repath -= dt;
    if (dD > 3.8) dog.calm += dt;
    // too close? off she goes (her bed is the one place she feels safe)
    if (playing && !dog.inBed && dD < 2.3 && dog.rethink <= 0) { dog.rethink = 0.45; if (dog.state !== 'flee' || dD < 1.6) dogFlee(P); }
    // follow Rein in (and out)
    if ((dog.state === 'follow' || rein.leaving) && dog.state !== 'flee' && dog.repath <= 0) {
      dog.repath = 0.6;
      if (rein.leaving) dog.state = 'follow';
      if (!rein.leaving && seated(rein)) dogToBed();
      else {
        const [fx, fz] = facing(rein.yaw), tx = rein.x - fx * 0.7, tz = rein.z - fz * 0.7;
        if (Math.hypot(tx - dog.x, tz - dog.z) > 0.5) { dog.path = [...route(dog.x, dog.z, tx, tz), [tx, tz]]; dog.goSpeed = rein.speed > 0.1 ? rein.speed * 1.1 : 1.2; }
      }
    }
    // walk
    dog.speed = 0;
    if (dog.path.length) {
      const p = dog.path[0], ex = p[0] - dog.x, ez = p[1] - dog.z, d = Math.hypot(ex, ez);
      if (d < 0.05) dog.path.shift();
      else { const st = Math.min(d, dog.goSpeed * dt); dog.x += ex / d * st; dog.z += ez / d * st; dog.speed = dog.goSpeed; dog.yawT = Math.atan2(-ex, -ez); }
      if (!dog.path.length) {   // arrived
        if (dog.state === 'tobed') { dog.state = 'bed'; dog.inBed = true; dog.t = rnd(30, 90); dog.yawT = 0.8; }
        else if (dog.state === 'flee') { dog.state = 'wary'; }
        else if (dog.state === 'wander') { dog.state = 'sniff'; dog.t = rnd(3, 7); }
      }
    } else {
      dog.t -= dt;
      if (dog.state === 'bed' && dog.t <= 0 && seated(rein) && Math.random() < 0.5) dogWander();
      else if (dog.state === 'bed' && dog.t <= 0) dog.t = rnd(20, 60);
      else if (dog.state === 'sniff' && dog.t <= 0) { if (Math.random() < 0.5) dogToBed(); else dogWander(); }
      else if (dog.state === 'wary') {   // keep an eye on him; once he's gone for a bit, back to bed
        dog.yawT = Math.atan2(dx, dz);   // half turned away, peeking back
        if (dog.calm > 2.5) { if (rein.leaving) dog.state = 'follow'; else if (Math.hypot(P.x - BED.x, P.z - BED.z) > 3) dogToBed(); else if (dog.calm > 6) { dog.calm = 0; dogWander(); } }
      }
    }
    // look and feel
    let d = dog.yawT - dog.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); dog.yaw += d * Math.min(1, dt * (dog.speed > 2 ? 14 : 8));
    if (dog.inBed) { dog.x += (BED.x - dog.x) * Math.min(1, dt * 6); dog.z += (BED.z - dog.z) * Math.min(1, dt * 6); }
    let look = 0;
    if (dog.inBed && dD < 3.2) { const want = Math.atan2(-dx, -dz); look = Math.max(-1.1, Math.min(1.1, Math.atan2(Math.sin(want - dog.yaw), Math.cos(want - dog.yaw)))); }
    dogAv.lying = dog.inBed; dogAv.look = look;
    dogAv.anxious = dog.inBed ? 0 : Math.max(0, Math.min(1, (5.5 - dD) / 3));
    dogAv.root.position.set(dog.x, 0, dog.z); dogAv.root.rotation.y = dog.yaw;
    dogAv.animate(dt, dog.speed);
  }

  // --- the Owen x Smash Bros. challenge
  const smash = { phase: 'idle', t: 0, next: 0, cool: 0 };
  const owen = byId.owen;
  function smashToSofa() {
    owen.plan = []; owen.step = null; owen.busy = true; smash.phase = 'walk'; smash.t = 0;
    owen.plan.push(stay(owen.at || owen.home, 1.1, { arms: 'none', start: () => say(owen, "...oh, it's ON.") }));
    owen.plan.push(goTo(owen, SOFA_OWEN, { speed: 1.7 }));
    owen.plan.push({ fn: () => { smash.phase = 'waiting'; smash.t = 0; say(owen, 'Grab a controller, Dom!', 3.5); } });
    owen.plan.push(stay(SOFA_OWEN, 1e9, { arms: 'game', until: () => smash.phase === 'ending' && smash.t > 2.6 }));
    owen.plan.push({ fn: () => { smash.phase = 'idle'; smash.cool = 15; owen.busy = false; } });
  }
  function endSmash(line) { smash.phase = 'ending'; smash.t = 0; say(owen, line, 3); hooks.onSmashEnd?.(); }

  // --- arrive / leave
  function arrive(n, instant) {
    if (n.id === 'rein') dogArrive(instant);
    n.here = true; n.leaving = false; n.av.root.visible = true; n.plan = []; n.step = null; n.at = null;
    if (instant) {
      const h = n.home;
      n.x = h.x; n.z = h.z; n.yaw = h.yaw; n.at = h;
      n.plan.push(stay(h, rnd(3, 40), { arms: n.def.role === 'chef' ? 'wipe' : n.def.role === 'yoga' ? 'yoga' : 'type', work: !!h.sit && n.def.role !== 'yana' }));
    } else { n.x = DOOR.x; n.z = DOOR.z; n.yaw = 0; }
  }
  function leave(n) {
    n.leaving = true;
    if (n === owen && smash.phase !== 'idle') { if (smash.phase === 'playing') hooks.onSmashEnd?.(); smash.phase = 'idle'; owen.busy = false; }
    n.plan = [goTo(n, { x: DOOR.x, z: DOOR.z, yaw: PI }), { fn: () => { n.here = false; n.av.root.visible = false; n.work.active = false; n.bubble.style.display = 'none'; } }];
    n.step = null;
  }

  // --- per-frame step runner
  function runStep(n, dt, now) {
    if (!n.step) {
      n.step = n.plan.shift() || null; n.t = 0;
      if (!n.step) { if (n.here && !n.leaving) think(n, now); return; }
      if (n.step.fn) { n.step.fn(); n.step = null; return; }
      if (n.step.go) n.step.i = n.step.i ?? 0;
      if (n.step.start && !n.step._s) { n.step._s = true; n.step.start(); }
    }
    const s = n.step; n.t += dt;
    if (s.go) {
      n.at = null; n.work.active = false;
      n.av.pose = 'stand'; n.av.arms = s.arms ?? 'none';
      const p = s.go[s.i];
      if (!p) { if (s.spot) { n.yawT = s.spot.yaw; n.at = s.spot; } n.step = null; n.speed = 0; return; }
      const dx = p[0] - n.x, dz = p[1] - n.z, d = Math.hypot(dx, dz);
      const v = s.speed ?? 1.3;
      if (d < 0.06) { s.i++; return; }
      const stepLen = Math.min(d, v * dt);
      n.x += dx / d * stepLen; n.z += dz / d * stepLen; n.speed = v;
      n.yawT = Math.atan2(-dx, -dz);
    } else if (s.wait !== undefined) {
      const sp = s.at;
      if (sp) { n.at = sp; n.x += (sp.x - n.x) * Math.min(1, dt * 10); n.z += (sp.z - n.z) * Math.min(1, dt * 10); if (sp.yaw !== undefined) n.yawT = sp.yaw; }
      n.speed = 0;
      n.av.pose = s.pose ?? 'stand'; n.av.sitH = sp?.sitH ?? 0.06; n.av.arms = s.arms ?? 'none';
      n.work.active = !!s.work; if (s.work) { n.work.x = n.x; n.work.z = n.z; }
      if (s.tick) s.tick(dt, n.t);
      if (n.held > 0) n.held -= dt;
      else if (n.t >= s.wait || (s.until && s.until())) { s.end?.(); n.step = null; }
    }
  }

  // ------------------------------------------------------------ public api
  let first = true, dapCool = 0;
  const tmp = new THREE.Vector3();
  const api = {
    npcs, byId, smash, dog,
    update(dt, now, P, playing) {
      // who should be in right now?
      for (const n of npcs) {
        const want = n.sched(now);
        if (want && !n.here) arrive(n, first);
        else if (want && n.leaving) { n.leaving = false; n.plan = []; n.step = null; }
        else if (!want && n.here && !n.leaving) leave(n);
      }
      first = false;
      for (const n of npcs) {
        if (!n.here) continue;
        runStep(n, dt, now);
        if (n.armsOT > 0) { n.armsOT -= dt; n.av.arms = n.armsO; }
        // turn to face Dom for a moment after talking to him (if standing)
        if (n.faceT > 0) { n.faceT -= dt; if (n.av.pose !== 'sit') n.yawT = Math.atan2(-(P.x - n.x), -(P.z - n.z)); }
        if (n.yawT !== undefined) { let d = n.yawT - n.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); n.yaw += d * Math.min(1, dt * 10); }
        n.av.root.position.set(n.x, 0, n.z); n.av.root.rotation.y = n.yaw;
        n.av.animate(dt, n.speed);
        if (n.laptop) {
          const on = n.av.pose === 'sit' && n.at === n.home;
          n.laptop.visible = on;
          if (on) { const [fx, fz] = facing(n.yaw); n.laptop.position.set(n.x + fx * 0.62, 0.755, n.z + fz * 0.62); n.laptop.rotation.y = n.yaw; n.laptopScr.color.setHSL(0.55 + 0.1 * Math.sin(now.getTime() / 3000), 0.7, 0.72); }
        }
        if (n.sayT > 0) n.sayT -= dt;
      }
      dogUpdate(dt, P, playing);
      // Daan daps you up whenever he sees you
      dapCool -= dt;
      const daan = byId.daan;
      if (playing && daan.here && !daan.leaving && dapCool <= 0 && Math.hypot(P.x - daan.x, P.z - daan.z) < 1.8) {
        dapCool = 45;
        const sit = daan.av.pose === 'sit';
        interrupt(daan, stay(daan.at && sit ? daan.at : null, 1.5, { pose: sit ? 'sit' : 'stand', arms: 'dap', start: () => { say(daan, pick(DAP), 2); daan.faceT = 1.5; hooks.onDap?.(daan); } }));
      }
      // Smash session
      smash.t += dt; smash.cool -= dt;
      if (smash.phase === 'waiting' && smash.t > 40) endSmash('Scared? Thought so.');
      if (smash.phase === 'playing') {
      }
      if (world.smashTV) {
        const tv = world.smashTV, on = smash.phase === 'waiting' || smash.phase === 'playing';
        if (on && !tv.userData.anim) { tv.material.map = tv.material.map.clone(); tv.material.map.needsUpdate = true; tv.userData.anim = true; }
        if (tv.userData.anim) {
          const m = tv.material.map;
          if (on && smash.phase === 'playing') {
            if (Math.random() < dt * 8) m.offset.set((Math.random() - 0.5) * 0.04, (Math.random() - 0.5) * 0.03);
            tv.material.color.setScalar(Math.random() < dt * 3 ? 1.6 : 1);
          } else { m.offset.set(0, 0); tv.material.color.setScalar(on ? 0.9 + 0.1 * Math.sin(smash.t * 3) : 1); }
        }
      }
    },
    // Dominic strikes a menacing pose. If he's right in front of Owen, Owen takes the challenge.
    menace(P) {
      if (!owen.here || owen.leaving || smash.phase !== 'idle' || smash.cool > 0 || !seated(owen) || owen.busy) return false;
      if (Math.hypot(P.x - owen.x, P.z - owen.z) > 2.3) return false;
      smashToSofa(); return true;
    },
    // pressing A by the sofa while Owen waits: sit down and play
    trySit(P) {
      if (smash.phase !== 'waiting' || Math.hypot(P.x - SOFA_DOM.x, P.z - SOFA_DOM.z) > 1.7) return null;
      smash.phase = 'playing'; smash.t = 0; smash.next = 2;
        return SOFA_DOM;
    },
    domStood(line = 'Rage quit?? Wow.') { if (smash.phase === 'playing') endSmash(line); },
    owenSay(line) { say(owen, line, 2.6); if (line === 'oh fuck this') { owen.armsO = 'facepalm'; owen.armsOT = 1.3; } },
    // Dominic is talking to someone: they stop what they're doing, turn to him and stay until the chat is over
    endTalk() { for (const n of npcs) n.talking = false; },
    get smashOn() { return smash.phase === 'playing'; },
    // the crew member Dom is facing (for the A button)
    nearest(P) {
      const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
      let best = null, bd = 1e9;
      for (const n of npcs) {
        if (!n.here) continue;
        const dx = n.x - P.x, dz = n.z - P.z, d = Math.hypot(dx, dz);
        if (d > 1.35) continue;
        const f = d < 0.3 ? 1 : (dx * fx + dz * fz) / d;
        if (f < 0.3) continue;
        if (d - f * 0.4 < bd) { bd = d - f * 0.4; best = n; }
      }
      return best;
    },
    talk(n) {
      n.talking = true;
      if (!(n.step && n.step.hold)) {
        const sit = n.av.pose === 'sit';
        interrupt(n, { hold: true, wait: 1.8, at: sit ? n.at : null, pose: sit ? 'sit' : 'stand', arms: 'talk',
          tick: () => { if (n.talking) { n.t = 0; n.faceT = 0.3; } } });
      }
      const a = pick(GENERIC), lines = n.def.lines || [a, pick(GENERIC.filter((l) => l !== a))];
      return lines.map((l) => `${n.name.toUpperCase()}: ${l}`);
    },
    // keep Dominic from walking through people
    // seated people never block (their chairs do); standing people bump you, but keep pushing and you slip past them
    pushOut(P, dt = 1 / 60) {
      if (dog.here && !dog.inBed) { const dx = P.x - dog.x, dz = P.z - dog.z, d = Math.hypot(dx, dz); if (d < 0.36 && d > 1e-4) { P.x = dog.x + dx / d * 0.36; P.z = dog.z + dz / d * 0.36; } }
      for (const n of npcs) {
        if (!n.here || n.av.pose === 'sit') continue;
        const dx = P.x - n.x, dz = P.z - n.z, d = Math.hypot(dx, dz), r = 0.38;
        if (d >= r || d < 1e-4) { n.pushT = 0; if (d >= r + 0.15) n.ghost = false; continue; }
        if (n.ghost) continue;                               // squeezing past: let Dominic through until he's clear
        n.pushT = (n.pushT || 0) + dt;
        if (n.pushT > 0.25) { n.ghost = true; if (n.sayT <= 0 && Math.random() < 0.5) say(n, pick(['Oops, sorry!', 'After you!', 'Whoa, excuse me!'])); continue; }
        P.x = n.x + dx / d * r; P.z = n.z + dz / d * r;
      }
    },
    // position the speech bubbles over heads
    drawBubbles(camera, rect, show) {
      for (const n of npcs) {
        const el = n.bubble;
        const vis = show && n.here && n.sayT > 0;
        if (!vis) { if (el.style.display !== 'none') el.style.display = 'none'; continue; }
        tmp.set(n.x, n.av.pose === 'sit' ? 1.75 : 1.95, n.z).project(camera);
        if (tmp.z > 1 || tmp.x < -1.1 || tmp.x > 1.1 || tmp.y < -1.1 || tmp.y > 1.1) { el.style.display = 'none'; continue; }
        el.style.display = 'block';
        el.style.left = Math.round(rect.left + (tmp.x * 0.5 + 0.5) * rect.width) + 'px';
        el.style.top = Math.round(rect.top + (-tmp.y * 0.5 + 0.5) * rect.height) + 'px';
        el.style.opacity = Math.min(1, n.sayT * 3);
      }
    },
  };
  return api;
}
