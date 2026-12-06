// Building kit: materials, world-UV boxes, colliders, cutaway groups, interactables.
import * as THREE from 'three';

export const SNAP = { value: new THREE.Vector2(240, 135) }; // PS1-style vertex snap grid (half the render res)
export const WOBBLE = { value: 0 }; // PS1 vertex wobble, off by default (O toggles)
// Chase-cam see-through: anything inside a cone from the camera to the player is not drawn,
// so walls and furniture passing in front of the camera vanish instead of shoving the camera.
export const CUT = { a: { value: new THREE.Vector3() }, b: { value: new THREE.Vector3() }, on: { value: 0 } };

const matCache = new Map();

// Lambert material with PS1 vertex snapping patched in.
export function mat(map, opts = {}) {
  const key = (map ? map.uuid : 'none') + JSON.stringify(opts);
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshLambertMaterial({ map, ...opts });
  if (map && map.userData.alpha) { m.transparent = true; m.alphaTest = 0.05; }
  // lamps (clearly emissive materials) glow in the post pass
  if (opts.emissive !== undefined && new THREE.Color(opts.emissive).getHSL({}).l > 0.18) m.userData.glow = 0.8;
  patchSnap(m);
  matCache.set(key, m);
  return m;
}
export function basic(map, opts = {}) {
  const m = new THREE.MeshBasicMaterial({ map, ...opts });
  patchSnap(m);
  return m;
}
export function patchSnap(m) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSnap = SNAP; sh.uniforms.uWobble = WOBBLE;
    sh.uniforms.uCutA = CUT.a; sh.uniforms.uCutB = CUT.b; sh.uniforms.uCutOn = CUT.on;
    sh.fragmentShader = 'uniform vec3 uCutA;\nuniform vec3 uCutB;\nuniform float uCutOn;\nvarying vec3 vCutW;\n' + sh.fragmentShader.replace('void main() {', `void main() {
      if (uCutOn > 0.5 && vCutW.y > 0.06) {
        vec3 ab = uCutB - uCutA; float L = length(ab); vec3 dr = ab / max(L, 1e-4);
        float s = dot(vCutW - uCutA, dr);
        if (s > 0.0 && s < L - 0.55 && length(vCutW - uCutA - dr * s) < mix(0.3, 0.8, s / L)) discard;
      }`);
    sh.vertexShader = 'uniform vec2 uSnap;\nuniform float uWobble;\nvarying vec3 vCutW;\n' + sh.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vCutW = (modelMatrix * vec4(transformed, 1.0)).xyz;
      if (uWobble > 0.5 && gl_Position.w > 0.0) {
        vec4 p = gl_Position; p.xyz /= p.w;
        p.xy = floor(p.xy * uSnap + 0.5) / uSnap;
        p.xyz *= p.w; gl_Position = p;
      }`);
    // glow marker: glowing materials write (1 - strength) into alpha; the post pass blooms only those pixels
    if (m.userData.glow) sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.a = ' + (1 - m.userData.glow).toFixed(3) + ';');
  };
  m.customProgramCacheKey = () => 'snap' + (m.userData.glow || '');
}
// mark a material as glowing (screens, lamps, LED signs): strength 0..1
export function glow(m, k = 1) { m.userData.glow = k; m.needsUpdate = true; return m; }

// Box whose UVs are scaled to world size so textures tile per `tile` metres.
export function boxGeo(w, h, d, tile = 1) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  // face order: +x, -x, +y, -y, +z, -z (4 verts each)
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
    const i = f * 4 + v;
    uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile);
  }
  return g;
}

export class Kit {
  constructor(scene) {
    this.scene = scene;
    this.colliders = [];     // {minX,maxX,minZ,maxZ}
    this.interactables = []; // {x,z,r,lines,name}
    this.cutGroups = new Map(); // name -> {tall:[], stub:[]}
    this.ceiling = [];       // meshes hidden in top-down view
    this.lights = [];
    this.animated = [];
    this.doors = [];
    this.screens = [];   // monitors that are on: main.js flips their image now and then
    this.parent = scene;
  }

  add(obj) { if (this.outside) obj.traverse((o) => o.layers.set(1)); this.parent.add(obj); return obj; }

  // Axis-aligned box defined by min corner + size. Returns the mesh.
  box(x, y, z, w, h, d, material, o = {}) {
    const m = new THREE.Mesh(boxGeo(w, h, d, o.tile ?? 1), material);
    m.position.set(x + w / 2, y + h / 2, z + d / 2);
    if (o.collide) this.collide(x, z, w, d);
    if (o.cut) this.cut(o.cut, m, o.stub);
    if (o.ceiling) this.ceiling.push(m);
    if (o.shadow) this.shadow(x + w / 2, z + d / 2, w * 1.25, d * 1.25);
    return this.add(m);
  }
  // centred variant
  cbox(cx, y, cz, w, h, d, material, o = {}) { return this.box(cx - w / 2, y, cz - d / 2, w, h, d, material, o); }

  cyl(cx, y, cz, rTop, rBot, h, material, seg = 8, o = {}) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), material);
    m.position.set(cx, y + h / 2, cz);
    if (o.collide) this.collide(cx - rBot, cz - rBot, rBot * 2, rBot * 2);
    if (o.shadow) this.shadow(cx, cz, rBot * 2.6, rBot * 2.6);
    return this.add(m);
  }

  // flat quad lying on the floor (y up)
  floorQuad(x, z, w, d, material, y = 0.003, tile = 1) {
    const g = new THREE.PlaneGeometry(w, d);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * d / tile);
    const m = new THREE.Mesh(g, material);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x + w / 2, y, z + d / 2);
    return this.add(m);
  }
  // vertical quad facing +z (rotY to turn it)
  wallQuad(cx, cy, cz, w, h, material, rotY = 0, tile = 0) {
    const g = new THREE.PlaneGeometry(w, h);
    if (tile) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * h / tile); }
    const m = new THREE.Mesh(g, material);
    m.position.set(cx, cy, cz); m.rotation.y = rotY;
    return this.add(m);
  }

  collide(x, z, w, d) { this.colliders.push({ minX: x, maxX: x + w, minZ: z, maxZ: z + d }); }

  shadow(cx, cz, w, d, y = 0.02) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.blobMat);
    m.rotation.x = -Math.PI / 2; m.position.set(cx, y, cz); m.renderOrder = 1;
    return this.add(m);
  }

  cut(name, mesh, stub) {
    if (!this.cutGroups.has(name)) this.cutGroups.set(name, { tall: [], stub: [], hidden: false });
    const g = this.cutGroups.get(name);
    g.tall.push(mesh);
    mesh.userData.cutGroup = name;
    if (stub) g.stub.push(stub);
  }

  // A wall segment that cuts away to a low stub when it blocks the camera.
  wall(x, z, w, d, h, material, group, o = {}) {
    const stubH = o.stubH ?? 0.35;
    const y0 = o.y0 ?? 0;
    let stub = null;
    if (y0 < 0.5) { // only ground-level walls leave a stub behind when cut away
      stub = new THREE.Mesh(boxGeo(w, stubH, d, o.tile ?? 1), this.capMat);
      stub.position.set(x + w / 2, y0 + stubH / 2, z + d / 2); stub.visible = false;
      this.add(stub);
    }
    const m = this.box(x, y0, z, w, h, d, material, { tile: o.tile, cut: group, stub });
    if (o.collide !== false && y0 < 1) this.collide(x, z, w, d);
    return m;
  }

  talk(x, z, r, name, lines) { this.interactables.push({ x, z, r, name, lines }); }
}
