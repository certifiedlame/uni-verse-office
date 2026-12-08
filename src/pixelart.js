// "Sharp bilinear" texture sampling for every built-in material.
// Texels stay hard-edged squares, but each texel edge is anti-aliased over exactly one screen pixel.
// Thin 1-texel lines therefore keep a constant weight while the camera moves, instead of popping
// between 0, 1 and 2 pixels wide (what plain nearest-neighbour sampling does at non-integer scales).
// When a texture is smaller than a pixel (far away) it falls back to normal mipmapped filtering.
import * as THREE from 'three';

THREE.ShaderChunk.map_pars_fragment = THREE.ShaderChunk.map_pars_fragment.replace(
  'uniform sampler2D map;',
  `uniform sampler2D map;
  vec4 pixelSample(sampler2D tex, vec2 uv) {
    vec2 size = vec2(textureSize(tex, 0));
    vec2 t = uv * size;
    vec2 fw = max(fwidth(t), vec2(1e-4));
    vec2 seam = floor(t + 0.5);
    vec2 st = seam + clamp((t - seam) / fw, -0.5, 0.5);
    return textureGrad(tex, st / size, dFdx(uv), dFdy(uv));
  }`
);
THREE.ShaderChunk.map_fragment = THREE.ShaderChunk.map_fragment.replace(
  'texture2D( map, vMapUv )',
  'pixelSample( map, vMapUv )'
);
if (!THREE.ShaderChunk.map_fragment.includes('pixelSample')) console.warn('pixelart: map_fragment patch did not apply');
