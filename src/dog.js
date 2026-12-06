// Frietje: Rein's windhond (a whippet-ish sighthound). Skinny, long legs, deep chest, tucked waist,
// rose ears and a thin tail. Very anxious: she trembles, flattens her ears and tucks her tail when you get close.
// Pose: api.lying = true -> curled up in her bed.  api.anxious 0..1 drives the trembling / ears / tail.
import * as THREE from 'three';
import { mat } from './kit.js';

export function buildDog(o = {}) {
  const coat = o.coat ?? 0xc9a27a, white = o.white ?? 0xf1ece4, dark = 0x1a1716;
  const M = (c) => mat(null, { color: c });
  const box = (w, h, d, c, parent, x = 0, y = 0, z = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M(c)); b.position.set(x, y, z); parent.add(b); return b; };
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);           // everything above the legs (lowered when lying down)

  // torso: deep chest, very narrow tucked-up waist, a little rump
  const torso = new THREE.Group(); torso.position.set(0, 0.42, 0); body.add(torso);
  box(0.15, 0.2, 0.22, coat, torso, 0, -0.01, -0.11);       // chest
  box(0.1, 0.08, 0.16, white, torso, 0, -0.08, -0.16);      // white chest / brisket
  box(0.11, 0.1, 0.2, coat, torso, 0, 0.03, 0.08);          // waist (tucked up high)
  box(0.13, 0.13, 0.1, coat, torso, 0, 0.0, 0.2);           // rump
  if (o.patch !== undefined) { box(0.155, 0.08, 0.1, o.patch, torso, 0, 0.06, -0.05); box(0.115, 0.06, 0.08, o.patch, torso, 0, 0.06, 0.12); }   // grey ticking on the back
  // neck + head
  const neck = new THREE.Group(); neck.position.set(0, 0.06, -0.2); torso.add(neck);
  const nk = box(0.07, 0.18, 0.08, coat, neck, 0, 0.07, -0.03); nk.rotation.x = -0.55;
  const head = new THREE.Group(); head.position.set(0, 0.16, -0.09); neck.add(head);
  box(0.09, 0.08, 0.11, coat, head, 0, 0, 0);               // skull
  box(0.055, 0.045, 0.12, coat, head, 0, -0.018, -0.1);     // long snout
  box(0.035, 0.03, 0.025, dark, head, 0, -0.008, -0.165);   // nose
  for (const s of [-1, 1]) box(0.012, 0.014, 0.012, dark, head, s * 0.035, 0.015, -0.045);   // eyes
  const ears = [-1, 1].map((s) => { const e = new THREE.Group(); e.position.set(s * 0.035, 0.035, 0.03); head.add(e); box(0.04, 0.012, 0.06, coat - 0x141414, e, s * 0.015, 0, 0.03); return e; });
  // tail: thin and long, from the rump
  const tail = new THREE.Group(); tail.position.set(0, 0.02, 0.25); torso.add(tail);
  box(0.022, 0.022, 0.3, coat, tail, 0, 0, 0.15);
  // legs: long and thin, pivot at shoulder / hip
  const legs = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => {
    const p = new THREE.Group(); p.position.set(sx * 0.05, 0.36, sz < 0 ? -0.15 : 0.18); body.add(p);
    box(0.035, 0.34, 0.045, coat, p, 0, -0.17, 0);
    box(0.04, 0.03, 0.06, white, p, 0, -0.345, -0.01);     // white socks
    return p;
  });
  // blob shadow
  const sh = new THREE.Mesh(new THREE.CircleGeometry(0.22, 8), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.25, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.014; sh.scale.set(0.7, 1.4, 1); root.add(sh);

  const api = { root, lying: false, anxious: 0, look: 0 };
  let phase = 0, t = 0;
  const cur = { by: 0, bp: 0, fl: 0, fr: 0, rl: 0, rr: 0, nk: 0, hy: 0, tail: 0, tailY: 0, ear: 0 };
  const tgt = { ...cur };
  api.animate = (dt, speed) => {
    t += dt;
    const moving = speed > 0.05 && !api.lying;
    phase += dt * (moving ? 5 + speed * 2.2 : 0);
    const a = api.anxious;
    Object.assign(tgt, { by: 0, bp: 0, nk: 0, hy: api.look, tail: 1.1 + a * 0.5, tailY: 0, ear: a });
    if (moving && speed > 2.6) {           // double-suspension gallop: front pair together, back pair together
      const s = Math.sin(phase), c = Math.cos(phase);
      tgt.fl = tgt.fr = s * 0.9; tgt.rl = tgt.rr = -c * 0.9; tgt.bp = s * 0.12; tgt.by = Math.abs(c) * 0.05; tgt.nk = 0.35; tgt.tail = 1.45;
    } else if (moving) {                    // trot: diagonal pairs
      const s = Math.sin(phase) * 0.5;
      tgt.fl = s; tgt.rr = s; tgt.fr = -s; tgt.rl = -s; tgt.by = Math.abs(Math.cos(phase)) * 0.015; tgt.nk = 0.15;
    } else { tgt.fl = tgt.fr = tgt.rl = tgt.rr = 0; }
    if (api.lying) {                        // curled up in the bed
      tgt.by = -0.25; tgt.fl = tgt.fr = 1.5; tgt.rl = tgt.rr = 1.35; tgt.nk = 0.65 - api.look * 0.0; tgt.tail = 1.55; tgt.tailY = 1.2; tgt.ear = 0.2;
      tgt.hy = api.look; if (Math.abs(api.look) > 0.01) tgt.nk = 0.1;   // lifts her head to keep an eye on you
    }
    const k = moving ? 1 - Math.exp(-dt * 25) : 1 - Math.exp(-dt * 7);
    for (const key in cur) cur[key] += (tgt[key] - cur[key]) * k;
    body.position.y = cur.by;
    body.rotation.x = cur.bp;
    legs[0].rotation.x = cur.fl; legs[1].rotation.x = cur.fr; legs[2].rotation.x = cur.rl; legs[3].rotation.x = cur.rr;
    neck.rotation.x = -cur.nk; head.rotation.y = cur.hy;
    tail.rotation.x = cur.tail; tail.rotation.y = cur.tailY;   // tucked between the legs when scared
    for (const [i, e] of ears.entries()) { e.rotation.z = (i ? -1 : 1) * (0.2 + cur.ear * 0.5); e.rotation.x = cur.ear * 0.4; }
    // trembling
    body.rotation.z = !api.lying && a > 0.3 ? Math.sin(t * 55) * 0.025 * a : 0;
  };
  return api;
}
