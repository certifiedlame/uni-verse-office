// Collapses all static meshes into one mesh per material to keep draw calls low
// (so it runs smoothly on whatever laptop the USB stick ends up in).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function bake(mesh) {
  mesh.updateWorldMatrix(true, false);
  let g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
  g.morphAttributes = {};
  g.clearGroups();
  g.applyMatrix4(mesh.matrixWorld);
  return g;
}

// Merge `meshes` by material; returns the new merged meshes (already added to scene).
export function mergeMeshes(scene, meshes) {
  const byMat = new Map();
  for (const m of meshes) {
    const key = m.material.uuid + '|' + m.layers.mask;
    if (!byMat.has(key)) byMat.set(key, []);
    byMat.get(key).push(m);
  }
  const out = [];
  for (const [, list] of byMat) {
    const material = list[0].material;
    if (list.length < 2) { out.push(list[0]); continue; }
    const geos = list.map(bake);
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) { out.push(...list); continue; }
    const mm = new THREE.Mesh(merged, material);
    mm.layers.mask = list[0].layers.mask;
    mm.renderOrder = Math.max(...list.map((m) => m.renderOrder));
    for (const m of list) m.removeFromParent();
    scene.add(mm);
    out.push(mm);
  }
  return out;
}

export function optimizeWorld(scene, world, keep) {
  const cutSet = new Set(); for (const [, g] of world.cutGroups) { g.tall.forEach((m) => cutSet.add(m)); g.stub.forEach((m) => cutSet.add(m)); }
  const ceilSet = new Set(world.ceiling);
  const skip = new Set([...world.sunPatches, ...keep]);
  const statics = [];
  scene.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material) || cutSet.has(o) || ceilSet.has(o) || skip.has(o)) return;
    if (o.userData.dynamic || o.userData.caster) return;
    statics.push(o);
  });
  const before = statics.length;
  const merged = mergeMeshes(scene, statics);
  // ceilings toggle together, so they merge as their own set
  world.ceiling = mergeMeshes(scene, [...ceilSet]);
  // each cut group merges per group (they toggle as a unit)
  for (const [, g] of world.cutGroups) { g.tall = mergeMeshes(scene, g.tall); g.tall.forEach((m) => (m.userData.cutGroup = [...world.cutGroups].find(([, v]) => v === g)[0])); if (g.stub.length) { g.stub = mergeMeshes(scene, g.stub); g.stub.forEach((m) => (m.visible = false)); } }
  // shadows: everything receives; opaque things cast. Cut-away groups cast through invisible
  // depth-only copies, so a hidden facade/tree still throws its shadow (sunbeams through windows!).
  scene.traverse((o) => {
    if (!o.isMesh || o.userData.caster) return;
    o.receiveShadow = true;
    o.castShadow = !o.material.transparent;
  });
  for (const [, g] of world.cutGroups) {
    for (const m of g.tall) {
      if (m.material.transparent) continue;
      const c = new THREE.Mesh(m.geometry, world.casterMat);
      m.updateWorldMatrix(true, false); c.matrixAutoUpdate = false; c.matrix.copy(m.matrixWorld);
      c.castShadow = true; c.userData.caster = true; c.frustumCulled = false;
      m.castShadow = false; scene.add(c); world.casters.push(c);
    }
    g.stub.forEach((m) => (m.castShadow = false));
  }
  // drop now-empty groups
  scene.traverse((o) => { if (o.isGroup && o.children.length === 0) o.userData.empty = true; });
  return { before, after: merged.length };
}
