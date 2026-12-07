import * as THREE from 'three';
import './pixelart.js';
import { buildTextures } from './textures.js';
import { buildWorld, ZONES, ROOMS } from './world.js';
import { buildAvatar } from './avatar.js';
import { SNAP, WOBBLE, CUT } from './kit.js';
import { optimizeWorld } from './merge.js';
import { Dialog, LocationSign, Clock, Prompt } from './hud.js';
import { createSfx } from './sfx.js';
import { createCrew, SOFA_DOM, tickerLine } from './crew.js';
import { createBrawl } from './brawl.js';

// ------------------------------------------------------------ renderer (low-res, integer-upscaled)
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const RES_STEPS = [160, 200, 240, 300];   // target low-res heights (P cycles)
let resIdx = matchMedia('(pointer: coarse)').matches ? 1 : 2;   // phones: chunkier pixels, fewer of them
let lowW = 427, lowH = 240;
const rt = new THREE.WebGLRenderTarget(lowW, lowH, { type: THREE.HalfFloatType, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter });
rt.depthBuffer = true;
rt.depthTexture = new THREE.DepthTexture(lowW, lowH);   // the post pass reads depth to know which room a pixel is in

const post = new THREE.ShaderMaterial({
  uniforms: { tScene: { value: rt.texture }, uLevels: { value: 32 }, uDither: { value: 1 }, uRes: { value: new THREE.Vector2(lowW, lowH) }, uNight: { value: 0 }, uGold: { value: 0 }, uInside: { value: 0 },
    tDepth: { value: rt.depthTexture }, uInvVP: { value: new THREE.Matrix4() }, uRoomA: { value: new THREE.Vector4() }, uRoomB: { value: new THREE.Vector4() }, uRoomMix: { value: 1 }, uDim: { value: 0 },
    uVP: { value: new THREE.Matrix4() }, uCamPos: { value: new THREE.Vector3() }, uCamDir: { value: new THREE.Vector3() }, uOrtho: { value: 1 }, uRefl: { value: 0 },
    uBlack: { value: 0 }, uWcL: { value: new THREE.Vector4() }, uWcR: { value: new THREE.Vector4() }, uWcLo: { value: new THREE.Vector4() }, uWcRo: { value: new THREE.Vector4() }, uInWc: { value: 0 }, uGlow: { value: 0.7 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    uniform sampler2D tScene; uniform float uLevels; uniform float uDither; uniform vec2 uRes; uniform float uNight; uniform float uGold; uniform float uInside; varying vec2 vUv;
    uniform sampler2D tDepth; uniform mat4 uInvVP; uniform vec4 uRoomA; uniform vec4 uRoomB; uniform float uRoomMix; uniform float uDim;
    uniform float uGlow;
    uniform float uBlack; uniform vec4 uWcL; uniform vec4 uWcR; uniform vec4 uWcLo; uniform vec4 uWcRo; uniform float uInWc;
    float inRoomHard(vec2 p, vec4 r){ vec2 o2 = max(r.xy - p, p - r.zw); return 1.0 - smoothstep(0.02, 0.08, max(o2.x, o2.y)); }
    uniform mat4 uVP; uniform vec3 uCamPos; uniform vec3 uCamDir; uniform float uOrtho; uniform float uRefl;
    float inRoom(vec2 p, vec4 r){ vec2 o2 = max(r.xy - p, p - r.zw); return 1.0 - smoothstep(0.04, 0.22, max(o2.x, o2.y)); }
    float bayer(vec2 p){ int x=int(mod(p.x,4.0)), y=int(mod(p.y,4.0)); int i=x+y*4;
      int m[16]; m[0]=0;m[1]=8;m[2]=2;m[3]=10;m[4]=12;m[5]=4;m[6]=14;m[7]=6;m[8]=3;m[9]=11;m[10]=1;m[11]=9;m[12]=15;m[13]=7;m[14]=13;m[15]=5;
      for(int k=0;k<16;k++){ if(k==i) return float(m[k])/16.0 - 0.5; } return 0.0; }
    vec3 toSRGB(vec3 c){ c = max(c, 0.0); return mix(c*12.92, 1.055*pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
    // glowing materials (screens, lamps, the LED ticker) mark themselves with alpha < 1 (kit.js glow())
    vec3 glowAt(vec2 uv){ vec4 s = texture2D(tScene, uv); return toSRGB(s.rgb) * clamp(1.0 - s.a, 0.0, 1.0); }
    void main(){
      vec3 c = toSRGB(texture2D(tScene, vUv).rgb);
      // polished floor: a hint of screen-space reflection (fresnel-weighted, fades at the screen edge)
      float dep0 = texture2D(tDepth, vUv).x;
      if (uRefl > 0.001 && dep0 < 1.0) {
        vec4 fw = uInvVP * vec4(vUv * 2.0 - 1.0, dep0 * 2.0 - 1.0, 1.0); fw /= fw.w;
        if (fw.y < 0.03 && fw.y > -0.05) {
          vec3 v = uOrtho > 0.5 ? uCamDir : normalize(fw.xyz - uCamPos);
          vec3 r = vec3(v.x, -v.y, v.z);
          vec3 p = fw.xyz + r * 0.02; float stp = 0.05; vec3 hc = vec3(0.0); float hit = 0.0;
          for (int i = 0; i < 28; i++) {
            p += r * stp; stp *= 1.14;
            vec4 cp = uVP * vec4(p, 1.0); vec3 nd = cp.xyz / cp.w; vec2 su = nd.xy * 0.5 + 0.5;
            if (su.x < 0.0 || su.x > 1.0 || su.y < 0.0 || su.y > 1.0) break;
            float sd = texture2D(tDepth, su).x;
            if (nd.z * 0.5 + 0.5 > sd) {
              vec4 sw = uInvVP * vec4(nd.xy, sd * 2.0 - 1.0, 1.0); sw /= sw.w;
              if (distance(sw.xyz, p) < 0.2 + stp) { hc = toSRGB(texture2D(tScene, su).rgb); vec2 e = min(su, 1.0 - su); hit = smoothstep(0.0, 0.1, min(e.x, e.y)) * (1.0 - float(i) / 28.0); }
              break;
            }
          }
          float fres = 0.12 + 0.35 * pow(1.0 - abs(v.y), 4.0);
          c = mix(c, hc, hit * fres * uRefl);
        }
      }
      // soft glow: a golden-angle spiral of taps around the pixel, only picking up glowing materials
      if (uGlow > 0.001) {
        vec3 gs = vec3(0.0); float ws = 0.0;
        for (int i = 0; i < 16; i++) {
          float fi = float(i), r = 1.0 + fi * 0.55, a = fi * 2.39996, w = exp(-r * 0.28);
          gs += glowAt(vUv + vec2(cos(a), sin(a)) * r / uRes) * w; ws += w;
        }
        c += gs / ws * uGlow * vec3(1.0, 0.95, 0.88);
      }
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, 1.1);                                    // saturation, a touch softer than before (nostalgic)
      c = c * vec3(1.0, 0.985, 0.95) + vec3(0.006);                // slightly warm, faded grade
      c += vec3(0.022, 0.012, 0.0) * (1.0 - smoothstep(0.0, 0.45, l));   // warm, lifted shadows
      // golden hour: warm the highlights; night: cool the shadows, keep lamps warm
      float L = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(c, c * vec3(1.10, 0.98, 0.82), uGold * smoothstep(0.2, 0.9, L));
      // evening: outside the shadows go moonlit blue, inside they glow amber
      float shade = uNight * (1.0 - smoothstep(0.2, 0.75, L));
      c = mix(c, c * mix(vec3(0.78, 0.84, 1.12), vec3(1.08, 0.96, 0.82), uInside), shade);
      c += vec3(0.016, 0.008, 0.0) * shade * uInside;
      // rooms you're not in fall into shadow
      float dep = texture2D(tDepth, vUv).x;
      if (uDim > 0.001 && dep < 1.0) {
        vec4 wp = uInvVP * vec4(vUv * 2.0 - 1.0, dep * 2.0 - 1.0, 1.0); wp /= wp.w;
        float m = mix(inRoom(wp.xz, uRoomB), inRoom(wp.xz, uRoomA), uRoomMix);
        float g = dot(c, vec3(0.299, 0.587, 0.114));
        c = mix(mix(vec3(g), c, 0.6) * (1.0 - uDim), c, m);
      }
      // toilets are pitch black from outside; step inside one and everything else goes black instead
      if (dep < 1.0) {
        vec4 wq = uInvVP * vec4(vUv * 2.0 - 1.0, dep * 2.0 - 1.0, 1.0); wq /= wq.w;
        float inL = inRoomHard(wq.xz, uWcL), inR = inRoomHard(wq.xz, uWcR);
        float outL = inRoomHard(wq.xz, uWcLo), outR = inRoomHard(wq.xz, uWcRo);   // incl. the toilets' own walls
        float vis = uInWc < 0.5 ? 1.0 - max(outL, outR) : (uInWc < 1.5 ? inL : inR);
        c *= vis;
      }
      vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * (0.5 + 0.4 * uNight);     // soft vignette (moody)
      float d = uDither * bayer(floor(vUv * uRes)) / uLevels;
      c *= 1.0 - uBlack;                                             // door transition fade
      c = floor((c + d) * uLevels + 0.5) / uLevels;                 // 5-bit per channel, like the GBA
      gl_FragColor = vec4(c, 1.0);
    }`,
  depthTest: false, depthWrite: false,
});
const postScene = new THREE.Scene();
const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
postScene.add(new THREE.Mesh(tri, post));
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

// ------------------------------------------------------------ cameras
// Main view: orthographic, steep 3/4 angle, pixel-snapped -> reads like a GBA map.
const PITCH = THREE.MathUtils.degToRad(56);
let VIEW_H = matchMedia('(pointer: coarse)').matches ? 8.5 : 12.5;   // metres of world visible vertically (+/- zooms); phones get a closer view
const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 140);
const persp = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 160);  // Legends cam + title drift
let camera = ortho;
const VIEW_DIR = new THREE.Vector3(0, Math.sin(PITCH), Math.cos(PITCH));   // from target towards camera
const CAM_UP = new THREE.Vector3(0, Math.cos(PITCH), -Math.sin(PITCH));
ortho.up.copy(CAM_UP);

function resize() {
  // integer pixel scale: every game pixel is exactly s x s screen pixels (no uneven pixels, no shimmer)
  const s = Math.max(1, Math.round(innerHeight / RES_STEPS[resIdx]));
  lowW = Math.ceil(innerWidth / s); lowH = Math.ceil(innerHeight / s);
  renderer.setSize(lowW, lowH, false);
  canvas.style.width = lowW * s + 'px'; canvas.style.height = lowH * s + 'px';
  rt.setSize(lowW, lowH);
  post.uniforms.uRes.value.set(lowW, lowH);
  SNAP.value.set(lowW / 2, lowH / 2);
  const aspect = lowW / lowH;
  ortho.top = VIEW_H / 2; ortho.bottom = -VIEW_H / 2; ortho.left = -VIEW_H / 2 * aspect; ortho.right = VIEW_H / 2 * aspect;
  ortho.updateProjectionMatrix();
  persp.aspect = aspect; persp.updateProjectionMatrix();
  const hs = Math.max(1, Math.floor(Math.min(innerHeight / 160, innerWidth / 250)));
  document.documentElement.style.setProperty('--px', hs + 'px');
}

// ------------------------------------------------------------ scene
const scene = new THREE.Scene();
const T = buildTextures();
const world = buildWorld(scene, T);
// big walls stay separate meshes: the chase camera raycasts against them
const blockers = [];
scene.traverse((o) => { if (o.isMesh && o.geometry.type === 'BoxGeometry') { o.geometry.computeBoundingBox(); const s = o.geometry.boundingBox.getSize(new THREE.Vector3()); if (s.y > 2.2 && (s.x > 0.25 || s.z > 0.25) && !o.userData.cutGroup) blockers.push(o); } });
const stats = optimizeWorld(scene, world, blockers);

// ------------------------------------------------------------ PCs: off until someone sits at them
// Each screen knows the spot in front of it where its user sits. When a worker (Dominic now, the crew
// later - push them into WORKERS) settles there, the PC flickers on, boots, shows the desktop, then work.
// When they leave, it stays on a few seconds and then switches off.
scene.updateMatrixWorld(true);
for (const s of world.screens) {
  const p = s.q.getWorldPosition(new THREE.Vector3()), n = s.q.getWorldDirection(new THREE.Vector3());
  s.sx = p.x + n.x * 0.8; s.sz = p.z + n.z * 0.8;
}
world.ticker.source = tickerLine;
// ?tick: drive the loop with a timer (for testing in a hidden/background tab, where animation frames never fire)
const nextFrame = new URLSearchParams(location.search).has('tick') ? (cb) => setTimeout(() => cb(performance.now()), 40) : requestAnimationFrame.bind(window);
const WORKERS = [];   // objects with x / z (P is added below)
function setScreen(s, tex, lit) { if (s.m.map !== tex) { s.m.map = tex; s.m.needsUpdate = false; } s.m.color.setHex(lit ? 0xdedede : 0x7a7a7a); }
function updateScreens(dt) {
  for (const s of world.screens) {
    const used = WORKERS.some((w) => w.active !== false && Math.hypot(w.x - s.sx, w.z - s.sz) < 0.75);
    s.idle = used ? 0 : s.idle + dt;
    s.t += dt;
    if (s.state === 'off' && used) { s.state = 'boot'; s.t = 0; }
    if ((s.state === 'on' || s.state === 'boot') && s.idle > 5) { s.state = 'shut'; s.t = 0; }
    if (s.state === 'boot') {        // blink, blink, blink... logo... desktop
      const t = s.t;
      if (t < 0.06 || (t > 0.18 && t < 0.24) || (t > 0.36 && t < 0.41)) setScreen(s, T.flash, true);
      else if (t < 0.55) setScreen(s, T.screen, false);
      else if (t < 1.6) setScreen(s, T.boot, true);
      else if (t < 2.4) setScreen(s, T.desktop, true);
      else { s.state = 'on'; s.t = 0; s.next = 0; }
    } else if (s.state === 'on') {
      if (s.t >= s.next) { setScreen(s, T.work[Math.random() * T.work.length | 0], true); s.next = s.t + 1.5 + Math.random() * 6; }
    } else if (s.state === 'shut') {
      if (s.t < 0.07) setScreen(s, T.flash, true); else { setScreen(s, T.screen, false); s.state = 'off'; }
    }
  }
}

const hemi = new THREE.HemisphereLight(0xe6eeff, 0x8a7560, 1.0);
const ambient = new THREE.AmbientLight(0xfff1e0, 0.35);
// the sun (or moon): shadows through the window frames
const sun = new THREE.DirectionalLight(0xfff0d6, 2.0);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 120 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
// soft light from above: little contact shadows under every desk, chair and plant (ignores roofs)
const skyFill = new THREE.DirectionalLight(0xdfe8ff, 0.5);
skyFill.castShadow = true;
skyFill.shadow.mapSize.set(1024, 1024);
Object.assign(skyFill.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 80 });
skyFill.shadow.bias = -0.0006; skyFill.shadow.normalBias = 0.04;
const SKYFILL_DIR = new THREE.Vector3(0.25, 1, 0.45).normalize();
scene.add(hemi, ambient, sun, sun.target, skyFill, skyFill.target);
// roof/facade casters must not block the overhead fill: their depth material discards for that light
const skipU = { value: 0 };
const casterDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
casterDepth.onBeforeCompile = (sh) => {
  sh.uniforms.uSkip = skipU;
  sh.fragmentShader = 'uniform float uSkip;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n if (uSkip > 0.5) discard;');
};
for (const c of world.casters) {
  c.customDepthMaterial = casterDepth;
  c.onBeforeShadow = (r, o, cam, shadowCam) => { const v = shadowCam === skyFill.shadow.camera ? 1 : 0; if (skipU.value !== v) { skipU.value = v; casterDepth.uniformsNeedUpdate = true; } };
}

// ------------------------------------------------------------ player (placeholder until the crew moves in)
// Dominic: all black, velcro track pants, keys on a chain dangling from the belt loop
const player = buildAvatar({ shirt: 0x1b1b1e, pants: 0x151517, pantsSheen: true, shoes: 0x1a1a1a, soles: 0xe8e6e0, hair: '#1e1612', keychain: true });
scene.add(player.root);
const DOOR = { x: 3.6, minX: 2.7, maxX: 4.5 };
const P = { x: DOOR.x, z: 4.2, yaw: 0, speed: 0, radius: 0.24 };
WORKERS.push(P);   // Dominic can sit down at any desk and the PC wakes up

// ------------------------------------------------------------ the crew (see crew.js)
let playerArmsT = 0, menaceT = 0, crewErr = false;
const crew = createCrew({ scene, world, WORKERS, hooks: {
  onDap: () => { if (P.seat) return; player.arms = 'dap'; playerArmsT = 1.3; blip(660, 0.05, 0.05); setTimeout(() => blip(990, 0.07, 0.05), 90); },
  onSmashEnd: () => standUp(),
  // someone walks up to Dom with something to say (see APPROACH in crew.js)
  canApproach: () => state === 'play' && !dialog.open && !brawl.isOpen && !P.seat && smokeT <= 0 && !smokePending && menaceT <= 0 && P.z < -0.3 && Math.abs(P.x) < 7,
  onApproach: (n, talk) => {
    crew.hold(n);
    P.yaw = Math.atan2(-(n.x - P.x), -(n.z - P.z));
    const who = n.name.toUpperCase() + ': ', pre = (l) => who + l;
    const choices = talk.choices.map(([label, reply, id]) => ({ label, pick() {
      dialog.show(['DOMINIC: ' + label, ...reply.map(pre)], portraitOf(n), id === 'cig'
        ? [{ label: '*head out to the tree*', pick: () => { crew.endTalk(); ciggies = Math.max(ciggies, 1); crew.smokeWith(n); startSmoke(true); } }]
        : null);
    } }));
    dialog.show(talk.lines.map(pre), portraitOf(n), choices);
    blip(990, 0.05, 0.04);
  },
  // the crew's smokers out by the tree: a wisp off the tip, or a big exhale
  onPuff: (av, exhale, yaw) => {
    if (!av.root.visible) return;
    if (!exhale) { av.cigTip.getWorldPosition(_v); puff(_v, { vy: 0.35, r: 0.015, grow: 0.07, life: 1.8, op: 0.35 }); return; }
    av.head.getWorldPosition(_v); _v.y -= 0.05;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw); _v.x += fx * 0.22; _v.z += fz * 0.22;
    for (let i = 0; i < 6; i++) puff(_v, { vx: fx * (0.5 + i * 0.08), vy: 0.12 + i * 0.03, vz: fz * (0.5 + i * 0.08), r: 0.04, grow: 0.28, life: 2.6 + i * 0.15, op: 0.5 });
  },
} });
function standUp() { if (!P.seat) return; const s = P.seat; P.seat = null; P.x = s.standX; P.z = s.standZ; player.pose = 'stand'; player.arms = 'none'; }
// a touch device? -> on-screen controls and lighter rendering
const TOUCH = matchMedia('(pointer: coarse)').matches;
if (TOUCH) {
  document.body.classList.add('touch');
  sun.shadow.mapSize.set(1024, 1024); skyFill.shadow.mapSize.set(512, 512);
}
const SUN_MAP = TOUCH ? 1024 : 2048, FILL_MAP = TOUCH ? 512 : 1024;

// ------------------------------------------------------------ input
const keys = new Set();
const pressed = new Set();
let padUpWas = false, padDnWas = false, touchVWas = 0;   // edges for moving through dialogue choices
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Tab'].includes(e.key)) e.preventDefault();
  if (!keys.has(e.code)) pressed.add(e.code);
  keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
// camera blend: 0 = Emerald (flat overhead), 1 = Legends (behind the shoulder); anything in between
const CAM_DEFAULT = 0.04;  // almost flat, with a touch of depth
const CAM_PRESETS = [CAM_DEFAULT, 0, 0.35, 1];
let camT = Math.min(1, Math.max(0, parseFloat(localStorage.getItem('uvCamT') ?? String(CAM_DEFAULT))));
if (!Number.isFinite(camT)) camT = CAM_DEFAULT;
const CAM_FREE = 0.15;      // above this the camera can be turned (Q/R, right stick, mouse drag)
let camYaw = 0;
let dragging = false, dragX = 0;
canvas.addEventListener('mousedown', (e) => { dragging = true; dragX = e.clientX; });
addEventListener('mouseup', () => (dragging = false));
addEventListener('mousemove', (e) => { if (dragging && camT > CAM_FREE) { camYaw -= (e.clientX - dragX) * 0.006; dragX = e.clientX; } });

let padPrev = [];
function readPad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const p = pads && [...pads].find((x) => x);
  if (!p) return null;
  const btn = (i) => !!(p.buttons[i] && p.buttons[i].pressed);
  const now = p.buttons.map((b) => b.pressed);
  const edge = (i) => now[i] && !padPrev[i];
  padPrev = now;
  const dz = (v) => (Math.abs(v) < 0.18 ? 0 : v);
  return { lx: dz(p.axes[0]), ly: dz(p.axes[1]), rx: dz(p.axes[2] ?? 0), a: edge(0), b: btn(1), y: edge(3), start: edge(9), pose: edge(6) || edge(7) || edge(2), bE: edge(1), xE: edge(2), dleft: btn(14), dright: btn(15), dup: btn(12), ddown: btn(13) };
}

// ------------------------------------------------------------ audio blips (tiny, generated)
let actx = null;
function blip(freq = 880, dur = 0.04, vol = 0.04, type = 'square') {
  try {
    actx = actx || new AudioContext();
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.value = freq; g.gain.value = vol;
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
    o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + dur);
  } catch (_) { /* audio is optional */ }
}

// ------------------------------------------------------------ touch controls (phones / tablets)
// left half: a floating joystick wherever the thumb lands; right half: drag to turn the camera (Legends modes);
// buttons A (talk), B (hold to run), POSE and CAM reuse the keyboard codes.
const touch = { ix: 0, iz: 0, run: false, id: null, ox: 0, oy: 0, camId: null, camX: 0 };
{
  const zone = document.getElementById('tzone'), stick = document.getElementById('stick'), knob = document.getElementById('knob');
  const R = () => Math.max(40, parseInt(getComputedStyle(document.documentElement).getPropertyValue('--px')) * 11);
  zone.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (e.clientX < innerWidth * 0.5 && touch.id === null) {
      touch.id = e.pointerId; touch.ox = e.clientX; touch.oy = e.clientY;
      stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px'; stick.classList.add('on'); knob.style.transform = '';
    } else if (touch.camId === null) { touch.camId = e.pointerId; touch.camX = e.clientX; }
    zone.setPointerCapture(e.pointerId);
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId === touch.id) {
      const r = R(); let dx = e.clientX - touch.ox, dy = e.clientY - touch.oy; const d = Math.hypot(dx, dy);
      touch.run = d > r * 1.35;
      if (d > r) { dx *= r / d; dy *= r / d; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      touch.ix = dx / r; touch.iz = dy / r;
    } else if (e.pointerId === touch.camId) { if (camT > CAM_FREE) camYaw -= (e.clientX - touch.camX) * 0.008; touch.camX = e.clientX; }
  });
  const end = (e) => {
    if (e.pointerId === touch.id) { touch.id = null; touch.ix = touch.iz = 0; touch.run = false; stick.classList.remove('on'); }
    if (e.pointerId === touch.camId) touch.camId = null;
  };
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
  for (const b of document.querySelectorAll('#tbtns b')) {
    const code = b.dataset.k;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.add('down'); if (!keys.has(code)) pressed.add(code); keys.add(code); b.setPointerCapture(e.pointerId); });
    const up = () => { b.classList.remove('down'); keys.delete(code); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
  }
}

// ------------------------------------------------------------ HUD
const sfx = createSfx();
player.onStep = (run) => sfx.step(run);
const dialog = new Dialog(); dialog.onBlip = () => blip(1200, 0.02, 0.015);
const sign = new LocationSign();
const clock = new Clock();
const prompt = new Prompt();
// portraits shown next to the dialog (assets/portraits/<id>.png, baked in by build.mjs); others fall back to their pixel face
const PORTRAITS = {};
for (const [id, url] of Object.entries(window.__PORTRAITS || {})) { const im = new Image(); im.src = url; PORTRAITS[id] = im; }
const portraitOf = (n) => PORTRAITS[n.id] || n.av.face;
// GRACHT BRAWL: the Smash-style game on the lounge TV (see brawl.js)
const brawl = createBrawl({
  canvas: document.getElementById('brawl'),
  onQuip: (line) => crew.owenSay(line),
  onSfx: (k) => ({ jump: () => blip(520, 0.05, 0.03), swing: () => blip(300, 0.03, 0.025, 'triangle'), charge: () => blip(180, 0.12, 0.03, 'sawtooth'),
    hit: () => blip(140, 0.06, 0.06, 'square'), bighit: () => { blip(90, 0.16, 0.08, 'sawtooth'); blip(60, 0.2, 0.06); },
    ko: () => { blip(880, 0.08, 0.05); setTimeout(() => blip(440, 0.25, 0.06, 'sawtooth'), 80); },
    game: () => { blip(660, 0.1, 0.05); setTimeout(() => blip(990, 0.2, 0.05), 120); }, select: () => blip(990, 0.05, 0.04) }[k]?.()),
  onEnd: (winner) => { brawl.close(); standUp(); crew.domStood(winner === 'dom' ? 'Rematch tomorrow. Watch.' : 'GG. Good game.'); },
});
// phones only play sound once it's been unlocked by a tap: do that on the very first touch / key
function unlockAudio() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (_) { /* iOS 17+: play even on silent */ }
  try { actx = actx || new AudioContext(); if (actx.state !== 'running') actx.resume(); } catch (_) { /* no audio */ }
  sfx.unlock();
}
for (const ev of ['pointerdown', 'touchend', 'keydown']) addEventListener(ev, unlockAudio, { passive: true });

// ------------------------------------------------------------ collision
function collide(nx, nz) {
  const r = P.radius;
  for (let it = 0; it < 2; it++) for (const c of world.colliders) {
    const cx = Math.max(c.minX, Math.min(nx, c.maxX)), cz = Math.max(c.minZ, Math.min(nz, c.maxZ));
    const dx = nx - cx, dz = nz - cz, d2 = dx * dx + dz * dz;
    if (d2 < r * r) {
      if (d2 > 1e-8) { const d = Math.sqrt(d2), push = (r - d) / d; nx += dx * push; nz += dz * push; }
      else { // centre inside the box: push out the shortest way
        const opts = [[c.minX - r - nx, 0], [c.maxX + r - nx, 0], [0, c.minZ - r - nz], [0, c.maxZ + r - nz]];
        opts.sort((a, b) => Math.abs(a[0] + a[1]) - Math.abs(b[0] + b[1]));
        nx += opts[0][0]; nz += opts[0][1];
      }
    }
  }
  return [nx, nz];
}
function zoneAt(x, z) { for (let i = ZONES.length - 1; i >= 0; i--) { const q = ZONES[i]; if (x >= q.minX && x <= q.maxX && z >= q.minZ && z <= q.maxZ) return q.name; } return ''; }

// ------------------------------------------------------------ game flow: title -> walk in -> play -> walk out -> close
const title = document.getElementById('title'), clockEl = document.getElementById('clock');
const fadeEl = document.getElementById('fade');
const endEl = document.getElementById('endcard');
let state = 'title', stateT = 0, doorFade = false;
let fade = 0, fadeTarget = 0, fadeSpeed = 4;
function setState(s) { state = s; stateT = 0; }
function start() {
  if (state !== 'title') return;
  title.classList.add('gone');
  blip(660, 0.08, 0.05); setTimeout(() => blip(990, 0.12, 0.05), 90);
  // cut to the street in front of the door; the character walks in by themselves
  fade = 1; fadeTarget = 0; fadeSpeed = 3;
  P.x = DOOR.x; P.z = 4.2; P.yaw = 0; P.speed = 0;
  snapCamera = true;
  sign.show('LIJNBAANSGRACHT');
  setState('intro');
}
title.addEventListener('click', start);
let exitDir = 1;
function exitGame() {
  exitDir = Math.sign(P.x) || 1;
  setState('exit');
  blip(520, 0.08, 0.05); setTimeout(() => blip(330, 0.14, 0.05), 100);
  fadeTarget = 1; fadeSpeed = 1.6;
}
// ------------------------------------------------------------ smoke break
// Geri hands out ciggies; with one in your pocket, heading off down the street takes you to the tree out front instead of ending the day
const SMOKE_SPOT = { x: 4.55, z: 8.8, yaw: Math.PI };
let ciggies = 0, smokeT = 0, smokePending = false, wispT = 0, exhaled = -1;
const SMOKE_LEN = 13.5, PUFF_CYCLE = 4.5;
const puffGeo = new THREE.IcosahedronGeometry(1, 0), puffs = [];
for (let i = 0; i < 40; i++) {
  const m = new THREE.Mesh(puffGeo, new THREE.MeshBasicMaterial({ color: 0xd9d6d0, transparent: true, opacity: 0, depthWrite: false }));
  m.visible = false; m.layers.enableAll(); scene.add(m); puffs.push({ m, t: 9, life: 1, vx: 0, vy: 0, vz: 0, r: 0.05, grow: 0.1, op: 0.5 });
}
function puff(pos, { vx = 0, vy = 0.3, vz = 0, r = 0.04, grow = 0.12, life = 2.2, op = 0.45 } = {}) {
  const p = puffs.find((q) => q.t >= q.life); if (!p) return;
  Object.assign(p, { t: 0, life, vx, vy, vz, r, grow, op }); p.m.position.copy(pos); p.m.rotation.set(Math.random() * 3, Math.random() * 3, 0); p.m.visible = true;
}
function updatePuffs(dt) {
  for (const p of puffs) {
    if (p.t >= p.life) continue;
    p.t += dt; const k = p.t / p.life;
    if (k >= 1) { p.m.visible = false; continue; }
    p.m.position.x += (p.vx + Math.sin(elapsed * 1.3 + p.life * 7) * 0.06) * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
    p.vx *= 1 - dt * 0.8; p.vz *= 1 - dt * 0.8;
    p.m.scale.setScalar(p.r + p.grow * k);
    p.m.material.opacity = p.op * Math.min(1, k * 6) * (1 - k);
  }
}
function geriCiggie() {
  if (ciggies > 0) return ["GERI: You've still got the one I gave you, man.", 'GERI: The tree out front. Go on.'];
  ciggies = 1;
  return ['GERI: Course, man. Here.', 'You got a ciggie from Geri!', "GERI: Tree out front. I'll join you in a bit."];
}
// talking to someone: their greeting, then a menu of things Dominic can say; each answer brings the menu back
// (minus what was already asked) until he says bye
function talkTo(n) { dialog.show(crew.talk(n), portraitOf(n), talkMenu(n, new Set())); }
function talkMenu(n, asked) {
  const left = crew.asks(n).filter((a) => !asked.has(a.label));
  return [...left.map((a) => ({ label: a.label, pick() { asked.add(a.label); const reply = a.id === 'ciggie' ? geriCiggie() : a.reply(); dialog.show(['DOMINIC: ' + a.label, ...reply], portraitOf(n), talkMenu(n, asked)); } })),
    { label: 'Cheers. Later!', pick: () => crew.endTalk() }];
}
function startSmoke(teleport) {
  if (teleport) { smokePending = true; fadeTarget = 1; fadeSpeed = 2.2; blip(520, 0.06, 0.04); }
  else beginSmoke();
}
function beginSmoke() {
  ciggies = Math.max(0, ciggies - 1); smokeT = SMOKE_LEN; exhaled = -1;
  P.x = SMOKE_SPOT.x; P.z = SMOKE_SPOT.z; P.yaw = SMOKE_SPOT.yaw; P.speed = 0;
  player.arms = 'smoke'; player.smokeUp = false; playerArmsT = 0;
  sign.show('SMOKE BREAK');
}
function endSmoke() { smokeT = 0; player.arms = 'none'; player.smokeUp = false; }
const _v = new THREE.Vector3();
function updateSmoke(dt) {
  smokeT -= dt;
  const t = SMOKE_LEN - smokeT, cyc = Math.floor(t / PUFF_CYCLE), ph = t % PUFF_CYCLE;
  const last = smokeT < 1.2;                                  // flick it in the tray at the end
  player.smokeUp = !last && ph > 0.5 && ph < 1.9;
  // a thin wisp off the tip, and a big lazy exhale after each drag
  if ((wispT -= dt) <= 0 && !last) { wispT = 0.28; player.cigTip.getWorldPosition(_v); puff(_v, { vy: 0.35, r: 0.015, grow: 0.07, life: 1.8, op: 0.35 }); }
  if (ph > 2.3 && exhaled !== cyc && !last) {
    exhaled = cyc;
    player.head.getWorldPosition(_v); _v.y -= 0.05;
    const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
    _v.x += fx * 0.22; _v.z += fz * 0.22;
    for (let i = 0; i < 6; i++) puff(_v, { vx: fx * (0.5 + i * 0.08), vy: 0.12 + i * 0.03, vz: fz * (0.5 + i * 0.08), r: 0.04, grow: 0.28, life: 2.6 + i * 0.15, op: 0.5 });
  }
  if (smokeT <= 0) { endSmoke(); dialog.show(['Ahh. That hit the spot.', 'Back to work.']); }
}
endEl.addEventListener('click', () => { if (state === 'end' && stateT > 4.8) location.reload(); });
// "menacing" letters drifting up around Dominic
function goGlyphs() {
  const r = canvas.getBoundingClientRect();
  const v = new THREE.Vector3(P.x, 1.9, P.z).project(camera);
  const cx = r.left + (v.x * 0.5 + 0.5) * r.width, cy = r.top + (-v.y * 0.5 + 0.5) * r.height;
  const hs = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--px'));
  [[-1, 0], [1, 0.15], [-0.6, 0.3], [0.8, 0.45]].forEach(([side, delay]) => {
    const el = document.createElement('div'); el.className = 'gogo'; el.textContent = '\u30B4';
    el.style.left = cx + side * hs * 14 + 'px'; el.style.top = cy - hs * 4 + 'px'; el.style.animationDelay = delay + 's';
    el.style.setProperty('--dx', side * hs * 4 + 'px');
    document.body.appendChild(el); setTimeout(() => el.remove(), 2300);
  });
}
function dogBedLines() {
  const d = crew.dog;
  if (!d.here) return ["Frietje's bed. Empty.", 'Rein and Frietje are not in today.'];
  if (d.inBed) return ['Frietje is curled up in her bed.', 'In here she is brave. She lets you', 'give her a very careful scratch.', 'Her tail thumps. Twice. Huge moment.'];
  return ["Frietje's bed. Empty right now.", 'She is somewhere nearby, keeping', 'a very nervous distance from you.'];
}
function strikePose() {
  menaceT = 1.3; player.arms = 'menace'; playerArmsT = 1.7;
  const o = crew.byId.owen;
  if (o.here && Math.hypot(o.x - P.x, o.z - P.z) < 2.3) P.yaw = Math.atan2(-(o.x - P.x), -(o.z - P.z));   // stare him down
  blip(98, 0.3, 0.07, 'sawtooth'); setTimeout(() => blip(73, 0.45, 0.07, 'sawtooth'), 180);
  goGlyphs();
  if (crew.menace(P)) setTimeout(() => { blip(880, 0.06, 0.05); setTimeout(() => blip(1320, 0.1, 0.05), 90); }, 700);
}
function showEnd() {
  setState('end');
  endEl.classList.add('show');
  setTimeout(() => {
    window.close(); // allowed when the page was opened directly (the launcher does this)
    setTimeout(() => { endEl.querySelector('.hint').textContent = 'You can close this window now  -  or press any key to go back in'; }, 400);
  }, 4200);
}

// ------------------------------------------------------------ camera update
const ray = new THREE.Raycaster();
ray.layers.enableAll();
const cutMeshes = [];
for (const [, g] of world.cutGroups) cutMeshes.push(...g.tall);
const chaseBlockers = blockers.concat(cutMeshes.filter((m) => !/^(tree|plant)/.test(m.userData.cutGroup)));
function setCeiling(v) { for (const m of world.ceiling) m.visible = v; }
const focus = new THREE.Vector3(P.x, 0.6, P.z);
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
const lastHit = new Map();   // cut group -> time it last blocked the view (hysteresis: no flicker)
let snapCamera = true;

const lerp = THREE.MathUtils.lerp;
function updateCamera(dt) {
  const inside = !shownOutside;
  if (camT < CAM_FREE) camYaw = 0;
  if (camT < 0.01) {
    camera = ortho;
    const want = new THREE.Vector3(P.x, 0.6, P.z - 1.0);   // frame a little ahead (north), GBA style
    if (snapCamera) focus.copy(want); else focus.lerp(want, 1 - Math.exp(-dt * 8));
    // snap to the pixel grid in screen space -> textures never swim while scrolling
    const px = VIEW_H / lowH;
    const u = focus.dot(CAM_UP);
    const f = focus.clone().addScaledVector(CAM_UP, Math.round(u / px) * px - u);
    f.x = Math.round(focus.x / px) * px;
    ortho.position.copy(f).addScaledVector(VIEW_DIR, 60);
    ortho.lookAt(f);
  } else {
    // one continuous rig: pitch drops, field of view opens up and the camera moves in as camT -> 1
    camera = persp;
    const t = camT;
    const pitch = THREE.MathUtils.degToRad(lerp(56, 12, Math.pow(t, 0.9)));
    const fov = Math.exp(lerp(Math.log(6), Math.log(62), Math.pow(t, 0.7)));
    const viewH = lerp(VIEW_H, 3.8, Math.pow(t, 0.6));
    const dist = viewH / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2));
    const target = new THREE.Vector3(P.x, lerp(0.6, 1.25, t), P.z + lerp(-1.0, 0, t));
    const dir = new THREE.Vector3(Math.sin(camYaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(camYaw) * Math.cos(pitch));
    const desired = target.clone().addScaledVector(dir, dist);
    const k = snapCamera ? 1 : 1 - Math.exp(-dt * 9);
    camPos.lerp(desired, k); camLook.lerp(target, k);
    persp.fov = fov; persp.near = Math.max(0.05, dist * 0.02); persp.far = dist + 160; persp.updateProjectionMatrix();
    persp.position.copy(camPos); persp.lookAt(camLook);
  }
  snapCamera = false;

  // cut away whatever blocks the view of the player (walls -> stubs; trees, props and people stay solid)
  const now = performance.now() / 1000;
  for (const hy of [0.3, 1.0, 1.7]) {
    const p = new THREE.Vector3(P.x, hy, P.z);
    let origin, d, far;
    if (camT < 0.01) { origin = p.clone().addScaledVector(VIEW_DIR, 60); d = VIEW_DIR.clone().negate(); far = 59.7; }
    else { origin = camera.position.clone(); d = p.clone().sub(origin); far = d.length() - 0.15; d.normalize(); }
    ray.set(origin, d); ray.far = far;
    for (const h of ray.intersectObjects(cutMeshes, false)) lastHit.set(h.object.userData.cutGroup, now);
  }
  if (camT < 0.75 && inside) { lastHit.set('front', now); lastHit.set('backUp', now); }
  if (camT < 0.75 && P.z < -25.2) { lastHit.set('back', now); lastHit.set('back296', now); lastHit.set('backUp', now); }
  for (const [name, g] of world.cutGroups) {
    const hide = now - (lastHit.get(name) ?? -9) < 0.6;
    if (g.hidden === hide) continue;
    g.hidden = hide;
    for (const m of g.tall) m.visible = !hide;
    for (const s of g.stub) s.visible = hide;
  }
  setCeiling(camera === persp && inside && persp.position.y < 3.4);
}

// camera slider UI (saved between runs)
const slider = document.getElementById('camT'), camVal = document.getElementById('camVal');
function setCamT(v, save = true) {
  camT = Math.min(1, Math.max(0, v)); slider.value = Math.round(camT * 100);
  camVal.textContent = String(Math.round(camT * 100)).padStart(3, ' ');
  document.getElementById('modeName').textContent = Math.abs(camT - CAM_DEFAULT) < 0.005 ? 'DEFAULT' : camT < 0.01 ? 'FLAT' : camT > 0.99 ? 'LEGENDS' : 'MIX ' + Math.round(camT * 100);
  if (save) localStorage.setItem('uvCamT', String(camT));
}
slider.addEventListener('input', () => setCamT(slider.value / 100));
slider.addEventListener('pointerup', () => slider.blur());
slider.addEventListener('keydown', (e) => e.preventDefault()); // arrows walk, they don't move the slider
setCamT(camT, false);

function placeShadow(light, dir, center, radius, mapSize) {
  const fwd = dir.clone().negate();
  const right = new THREE.Vector3().crossVectors(fwd, Math.abs(fwd.y) > 0.99 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0)).normalize();
  const up = new THREE.Vector3().crossVectors(right, fwd);
  const texel = (radius * 2) / mapSize;
  const a = center.dot(right), b = center.dot(up);
  const c = center.clone().addScaledVector(right, Math.round(a / texel) * texel - a).addScaledVector(up, Math.round(b / texel) * texel - b);
  light.target.position.copy(c);
  light.position.copy(c).addScaledVector(dir, 50);
}

// ------------------------------------------------------------ time of day (real clock)
// Real sun position for Amsterdam from the computer's clock. The facade of 297 faces roughly SSE
// (azimuth 160deg), which is why the sun pours in through the front windows around midday.
const LAT = 52.37 * Math.PI / 180, LON = 4.89, FACADE_AZ = 160;
let timeOffsetH = 0;   // [ and ] shift the clock (handy to preview dusk/dawn)
const nowShifted = () => new Date(Date.now() + timeOffsetH * 3600e3);
function solar(now) {
  const start = Date.UTC(now.getUTCFullYear(), 0, 0);
  const N = (now.getTime() - start) / 864e5;
  const decl = -23.44 * Math.cos(2 * Math.PI / 365 * (N + 10)) * Math.PI / 180;
  const utcH = now.getUTCHours() + now.getUTCMinutes() / 60 + now.getUTCSeconds() / 3600;
  const ha = (15 * (utcH + LON / 15 - 12)) * Math.PI / 180;
  const el = Math.asin(Math.sin(LAT) * Math.sin(decl) + Math.cos(LAT) * Math.cos(decl) * Math.cos(ha));
  const azS = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(LAT) - Math.tan(decl) * Math.cos(LAT));
  return { el: el * 180 / Math.PI, az: azS * 180 / Math.PI + 180 };
}
function worldDir(azDeg, elDeg) { // direction TOWARDS the light, in world space
  const a = (azDeg - FACADE_AZ) * Math.PI / 180, e = elDeg * Math.PI / 180;
  return new THREE.Vector3(-Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).normalize();
}
function ramp(stops, x) { // [[x, '#hex'], ...] -> Color
  if (x <= stops[0][0]) return new THREE.Color(stops[0][1]);
  for (let i = 1; i < stops.length; i++) if (x <= stops[i][0]) {
    const t = (x - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]);
    return new THREE.Color(stops[i - 1][1]).lerp(new THREE.Color(stops[i][1]), t);
  }
  return new THREE.Color(stops[stops.length - 1][1]);
}
const SKY = [[-18, '#090d22'], [-10, '#1a1c46'], [-5, '#55407a'], [-1.5, '#c0607e'], [1, '#f08a5a'], [5, '#f6b77a'], [12, '#bcd8ee'], [30, '#93c6f0']];
const SUNC = [[-2, '#ff7a50'], [2, '#ffa874'], [6, '#ffd4ae'], [12, '#fff0e2'], [30, '#fffaf5']];
const ss = THREE.MathUtils.smoothstep;
const skyNow = new THREE.Color(), VOID = new THREE.Color(0x000000);
const sunDir = new THREE.Vector3(0, 1, 0);
let lastEl = 99;
function updateDaylight(now) {
  const { el, az } = solar(now);
  lastEl = el;
  const day = ss(el, -4, 14);
  const sky = ramp(SKY, el);
  skyNow.copy(sky);
  // sun by day, moon by night (same light, swapped smoothly through twilight)
  // keep the patch of sunlight on the floor bright even when the winter sun is low
  const sunI = ss(el, -1.5, 5) * Math.min(4.4, 1.55 / Math.max(0.3, Math.sin(Math.max(el, 2) * Math.PI / 180)));
  const moonI = (1 - ss(el, -9, -3)) * 0.45;
  if (sunI >= moonI) { sunDir.copy(worldDir(az, Math.max(el, 2))); sun.color.copy(ramp(SUNC, el)); sun.intensity = sunI; }
  else { sunDir.copy(worldDir(az + 180, 38)); sun.color.set(0x8fa6ff); sun.intensity = moonI; }
  hemi.color.copy(sky).lerp(new THREE.Color(0xffffff), 0.35);
  hemi.groundColor.set(day > 0.5 ? 0x837c74 : insideNow ? 0x443a30 : 0x2a2a40);
  hemi.intensity = 0.28 + 0.5 * day;
  ambient.color.copy(new THREE.Color(0xf7f5f1).lerp(new THREE.Color(insideNow ? 0xc4aa8a : 0x8898c8), 1 - ss(el, -6, 8)));
  ambient.intensity = 0.18 + 0.12 * day;
  skyFill.color.copy(hemi.color); skyFill.intensity = 0.2 + 0.55 * day;
  const lamps = 1 - ss(el, -4, 10);
  for (const l of world.lights) l.intensity = (0.7 + 3.0 * lamps) * (l.userData.boost ?? 1);
  for (const g of world.glows) g.material.opacity = 0.3 + 0.7 * lamps;
  for (const l of world.streetLights) l.intensity = 5 * (1 - ss(el, -3, 3));
  world.litWin.opacity = 0.85 * (1 - ss(el, -6, 1));
  post.uniforms.uNight.value = 1 - ss(el, -10, 2);
  post.uniforms.uGlow.value = 0.7 + 0.55 * post.uniforms.uNight.value;   // screens and lamps glow more after dark
  post.uniforms.uGold.value = Math.max(0, 1 - Math.abs(el - 3) / 7) * 0.5;
}

// ------------------------------------------------------------ interaction
function nearestTalk() {
  const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
  let best = null, bestD = 1e9;
  for (const it of world.interactables) {
    const dx = it.x - P.x, dz = it.z - P.z, d = Math.hypot(dx, dz);
    if (d > it.r + 0.55) continue;
    const facing = d < 0.3 ? 1 : (dx * fx + dz * fz) / d;
    if (facing < 0.2) continue;
    const score = d - facing * 0.5;
    if (score < bestD) { bestD = score; best = it; }
  }
  return best;
}

// ------------------------------------------------------------ main loop
let last = performance.now(), currentZone = '', elapsed = 0, lastSecond = -1, timeDirty = true;
let insideNow = false;
// door transition: crossing the threshold dips to black, swaps inside/outside, then fades back in
let shownOutside = true, thrFade = 0, doorDir = 0;
// --- the jukebox: plays the tracks baked in from assets/music (window.__MUSIC), louder as you get closer
const music = { el: new Audio(), list: window.__MUSIC || [], i: -1, playing: false };
music.el.addEventListener('ended', () => { music.playing = false; playTrack(music.i + 1); });
function playTrack(i) {
  if (!music.list.length) return false;
  music.i = ((i % music.list.length) + music.list.length) % music.list.length;
  music.el.src = music.list[music.i].url; music.el.play().catch(() => {}); music.playing = true;
  return true;
}
function jukeboxPress() {
  if (!music.list.length) return ['The jukebox, hooked up to the studio iPad.', 'No tracks loaded yet...', 'Somebody queue something up!'];
  if (music.playing && music.i === music.list.length - 1) { music.el.pause(); music.playing = false; return ['The jukebox goes quiet.', 'Press again to start the playlist over.']; }
  playTrack(music.i + 1);
  const [artist, ...rest] = music.list[music.i].name.split(' - ');
  return ['The studio iPad flicks to the next track.', 'NOW PLAYING:', ...(rest.length ? [artist, rest.join(' - ')] : [artist])];
}
// --- room dimming state
let roomNow = null, roomPrev = null;
const roomVec = (r) => new THREE.Vector4(r.minX, r.minZ, r.maxX, r.maxZ);
post.uniforms.uWcL.value.copy(roomVec(ROOMS.find((r) => r.name === 'wcL')));
post.uniforms.uWcR.value.copy(roomVec(ROOMS.find((r) => r.name === 'wcR')));
// seen from outside, the toilet's own walls go black too - all but the wall it shares with the office
post.uniforms.uWcLo.value.copy(post.uniforms.uWcL.value).add(new THREE.Vector4(-0.2, -0.2, 0, 0.2));
post.uniforms.uWcRo.value.copy(post.uniforms.uWcR.value).add(new THREE.Vector4(0, -0.2, 0.2, 0.2));
function roomAt(x, z) { return ROOMS.find((r) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ) || null; }
// --- time slider (scrub the day to check the lighting)
const timeSlider = document.getElementById('timeT'), timeVal = document.getElementById('timeVal');
let timeDragging = false;
timeSlider.addEventListener('input', () => {
  timeDragging = true;
  // keep whichever calendar day is showing; only the time of day moves
  const day = nowShifted(); day.setHours(0, 0, 0, 0);
  timeOffsetH = (day.getTime() + timeSlider.value * 60000 - Date.now()) / 3600000;
  timeDirty = true;
});
timeSlider.addEventListener('change', () => { timeDragging = false; });
timeSlider.addEventListener('pointerup', () => { timeDragging = false; timeSlider.blur(); });
timeSlider.addEventListener('keydown', (e) => e.preventDefault());
document.getElementById('timeNow').addEventListener('click', () => { timeOffsetH = 0; timeDirty = true; });
// calendar days: step a whole day back / forward to check who is in on which day
document.getElementById('dayPrev').addEventListener('click', () => { timeOffsetH -= 24; timeDirty = true; });
document.getElementById('dayNext').addEventListener('click', () => { timeOffsetH += 24; timeDirty = true; });
const DAYN = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'], MONN = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
function syncTimeUI(now) {
  if (!timeDragging) timeSlider.value = now.getHours() * 60 + now.getMinutes();
  timeVal.textContent = DAYN[now.getDay()] + ' ' + String(now.getDate()).padStart(2, '0') + ' ' + MONN[now.getMonth()] + ' ' + String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0') + (Math.abs(timeOffsetH) < 0.01 ? ' LIVE' : '');
}
const tmp = new THREE.Vector3();

function move(ix, iz, dt, maxSpeed, collideOn = true) {
  let len = Math.hypot(ix, iz); if (len > 1) { ix /= len; iz /= len; len = 1; }
  P.speed += (len * maxSpeed - P.speed) * Math.min(1, dt * 12);
  if (len < 0.05) return;
  const want = Math.atan2(-ix, -iz);
  let dy = want - P.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  P.yaw += dy * Math.min(1, dt * 14);
  let nx = P.x + (ix / len) * P.speed * dt, nz = P.z + (iz / len) * P.speed * dt;
  if (collideOn) [nx, nz] = collide(nx, nz);
  P.x = nx; P.z = nz;
}

function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000); last = nowMs; elapsed += dt; stateT += dt;
  const now = nowShifted();
  const pad = readPad();
  const act = pressed.has('KeyZ') || pressed.has('Space') || pressed.has('Enter') || pressed.has('KeyE') || (pad && pad.a);

  if (state === 'title') { if (act || (pad && pad.start)) start(); }
  else if (state === 'intro') {
    // walk up to the door and in, with a quick Pokemon-style door fade on the threshold
    move((DOOR.x - P.x) * 2, -1, dt, 2.2, false);
    if (!doorFade && P.z < -0.35) { doorFade = true; fadeTarget = 1; fadeSpeed = 7; blip(440, 0.06, 0.04); }
    if (doorFade && fadeTarget === 1 && fade >= 0.99) { fadeTarget = 0; fadeSpeed = 5; snapCamera = true; }
    if (doorFade && P.z < -1.9) { doorFade = false; P.speed = 0; fadeTarget = 0; fadeSpeed = 5; setState('play'); }
  }
  else if (state === 'play') {
    if (brawl.isOpen) {                       // on the sofa playing GRACHT BRAWL
      P.speed = 0;
      const ix = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + (pad ? pad.lx + (pad.dright ? 1 : 0) - (pad.dleft ? 1 : 0) : 0) + touch.ix;
      const up = keys.has('KeyW') || keys.has('ArrowUp') || (pad && (pad.ly < -0.5 || pad.dup)) || touch.iz < -0.6;
      const down = keys.has('KeyS') || keys.has('ArrowDown') || (pad && (pad.ly > 0.5 || pad.ddown)) || touch.iz > 0.6;
      const jump = pressed.has('ArrowUp') || pressed.has('KeyW') || pressed.has('KeyZ') || pressed.has('Space') || (pad && pad.a);
      const atk = pressed.has('KeyX') || pressed.has('ShiftLeft') || pressed.has('ShiftRight') || pressed.has('KeyJ') || pressed.has('KeyK') || (pad && (pad.bE || pad.xE || pad.pose));
      brawl.update(dt, { ix: Math.max(-1, Math.min(1, ix)), up, down, jump, atk, confirm: jump || atk || pressed.has('Enter') });
      if (pressed.has('Escape')) { brawl.close(); standUp(); crew.domStood(); }
    }
    else if (smokePending || smokeT > 0) {     // smoke break: stand by the tree; walk to put it out early
      move(0, 0, dt, 0);
      if (smokePending && fade >= 0.99) { smokePending = false; beginSmoke(); snapCamera = true; fadeTarget = 0; fadeSpeed = 2.5; }
      else if (!smokePending) {
        const walk = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].some((c) => keys.has(c)) || (pad && Math.hypot(pad.lx, pad.ly) > 0.5) || Math.hypot(touch.ix, touch.iz) > 0.5;
        if (walk && SMOKE_LEN - smokeT > 1) endSmoke(); else updateSmoke(dt);
      }
    }
    else if (dialog.open) {
      move(0, 0, dt, 0);                       // stand still while talking (no walk cycle running on)
      const up = pressed.has('ArrowUp') || pressed.has('KeyW') || (pad && pad.dup && !padUpWas), dn = pressed.has('ArrowDown') || pressed.has('KeyS') || (pad && pad.ddown && !padDnWas);
      const tv = touch.iz < -0.6 ? -1 : touch.iz > 0.6 ? 1 : 0;
      if ((up || (tv < 0 && touchVWas >= 0)) && dialog.move(-1)) blip(880, 0.02, 0.02);
      if ((dn || (tv > 0 && touchVWas <= 0)) && dialog.move(1)) blip(880, 0.02, 0.02);
      touchVWas = tv; padUpWas = !!pad?.dup; padDnWas = !!pad?.ddown;
      if (act) { dialog.advance(); blip(700, 0.03, 0.03); if (!dialog.open) crew.endTalk(); }
    }
    else {
      let ix = 0, iz = 0;
      if (keys.has('KeyW') || keys.has('ArrowUp')) iz -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) iz += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;
      if (pad) { ix += pad.lx + (pad.dright ? 1 : 0) - (pad.dleft ? 1 : 0); iz += pad.ly + (pad.ddown ? 1 : 0) - (pad.dup ? 1 : 0); }
      ix += touch.ix; iz += touch.iz;
      if (camYaw !== 0) { const c = Math.cos(camYaw), s = Math.sin(camYaw); [ix, iz] = [ix * c + iz * s, -ix * s + iz * c]; }
      const run = keys.has('ShiftLeft') || keys.has('ShiftRight') || (pad && pad.b) || touch.run;
      if (P.seat) {                       // on the sofa: push the stick to get up again
        P.speed = 0;
        if (Math.hypot(ix, iz) > 0.45) { standUp(); crew.domStood(); }
      } else if (menaceT > 0) move(0, 0, dt, 0);
      else move(ix, iz, dt, run ? 4.6 : 2.3);
      if (!P.seat) crew.pushOut(P, dt);
      if ((pressed.has('KeyX') || (pad && pad.pose)) && !P.seat && menaceT <= 0) strikePose();
      if (act) {
        const seat = !P.seat && crew.trySit(P);
        const n = seat ? null : crew.nearest(P), it = seat ? null : nearestTalk();
        if (seat) { P.seat = seat; P.x = seat.x; P.z = seat.z; P.yaw = seat.yaw; blip(990, 0.05, 0.04); brawl.open(); }
        else if (n && (!it || Math.hypot(n.x - P.x, n.z - P.z) < Math.hypot(it.x - P.x, it.z - P.z) + 0.3)) { talkTo(n); blip(990, 0.05, 0.04); }
        else if (it) {
          if (it.name === 'mirror') dialog.show(['You look into the tiny mirror.', "DOMINIC: ...lookin' good."], PORTRAITS.dom);
          else if (it.name === 'ashtray') { if (ciggies > 0) startSmoke(false); else dialog.show(['A dented tin tray on the tree pit, full of butts.', "Geri's smoking spot. You'd need a ciggie first."]); }
          else if (it.name === 'dogbed') dialog.show(dogBedLines(), crew.dog.here && crew.dog.inBed ? PORTRAITS.frietje : null);
          else dialog.show(it.name === 'jukebox' ? jukeboxPress() : it.lines);
          blip(990, 0.05, 0.04);
        }
      }
      if (camT > CAM_FREE) {
        if (keys.has('KeyQ')) camYaw += dt * 2.2;
        if (keys.has('KeyR')) camYaw -= dt * 2.2;
        if (pad) camYaw -= pad.rx * dt * 2.6;
      }
      // the street is free to walk; heading off either end of it ends the game (or, with a ciggie, goes for a smoke)
      if (!P.seat && P.z > -0.35 && Math.abs(P.x) > 37) { if (ciggies > 0) { P.x = Math.sign(P.x) * 36.5; startSmoke(true); } else exitGame(); }
    }
    if (pressed.has('KeyC') || pressed.has('Tab') || (pad && pad.y)) {
      const ci = CAM_PRESETS.findIndex((p) => Math.abs(p - camT) < 0.005);
      setCamT(CAM_PRESETS[(ci + 1) % CAM_PRESETS.length]); camYaw = camT > CAM_FREE ? P.yaw : 0; snapCamera = true; blip(520, 0.05, 0.04);
    }
  }
  else if (state === 'exit') {
    move(exitDir, 0, dt, 2.0, false);                 // keep walking off down the street
    if (fade >= 0.99) showEnd();
  }
  else if (state === 'end') {
    if (stateT > 4.8 && (pressed.size || (pad && (pad.a || pad.start)))) location.reload();
  }
  if (pressed.has('BracketRight')) { timeOffsetH += 0.5; timeDirty = true; }
  if (pressed.has('BracketLeft')) { timeOffsetH -= 0.5; timeDirty = true; }
  if (pressed.has('Comma')) setCamT(camT - 0.05);
  if (pressed.has('Period')) setCamT(camT + 0.05);
  if (pressed.has('KeyM')) { sfx.toggleMute(); music.el.muted = !music.el.muted; }
  if (pressed.has('KeyP')) { resIdx = (resIdx + 1) % RES_STEPS.length; resize(); }
  if (pressed.has('KeyO')) WOBBLE.value = 1 - WOBBLE.value;
  if (pressed.has('KeyH')) document.getElementById('help').classList.toggle('hidden');
  if (pressed.has('Equal') || pressed.has('NumpadAdd')) { VIEW_H = Math.max(7, VIEW_H - 1.5); resize(); }
  if (pressed.has('Minus') || pressed.has('NumpadSubtract')) { VIEW_H = Math.min(20, VIEW_H + 1.5); resize(); }
  pressed.clear();

  // fade overlay
  fade += Math.sign(fadeTarget - fade) * Math.min(Math.abs(fadeTarget - fade), dt * fadeSpeed);
  fadeEl.style.opacity = fade;

  try { crew.update(dt, now, P, state === 'play', insideNow); } catch (e) { if (!crewErr) { crewErr = true; console.error(e); } }   // a crew bug must never freeze the game
  updatePuffs(dt);
  if (menaceT > 0) menaceT -= dt;
  if (playerArmsT > 0) { playerArmsT -= dt; if (playerArmsT <= 0) player.arms = 'none'; }
  if (P.seat) { player.pose = 'sit'; player.sitH = P.seat.sitH; if (playerArmsT <= 0) player.arms = crew.smashOn ? 'game' : 'none'; }
  else player.pose = 'stand';
  player.root.position.set(P.x, 0, P.z);
  player.root.rotation.y = P.yaw;
  player.animate(dt, P.speed);
  sfx.update(dt, P.speed, player);

  const z = zoneAt(P.x, P.z);
  if (z !== currentZone) { currentZone = z; if (state === 'play' && z !== 'LIJNBAANSGRACHT') sign.show(z); }

  for (const fn of world.animated) fn(elapsed);
  updateScreens(dt);
  world.ticker.update(dt);
  for (const d of world.doors) { // doors swing open as you walk up, and fall shut behind you
    const want = Math.hypot(P.x - d.x, P.z - d.z) < 1.45 ? 1 : 0;
    d.t += (want - d.t) * Math.min(1, dt * (want ? 9 : 4));
    d.g.rotation.y = d.closed + (d.open - d.closed) * d.t;
  }
  if (now.getSeconds() !== lastSecond || timeDirty) { lastSecond = now.getSeconds(); timeDirty = false; updateDaylight(now); clock.update(now); syncTimeUI(now); }
  const sc = state === 'title' ? new THREE.Vector3(3.6, 0, 0) : new THREE.Vector3(P.x, 0, P.z - 1.5);
  placeShadow(sun, sunDir, sc, 15, SUN_MAP);
  placeShadow(skyFill, SKYFILL_DIR, sc, 14, FILL_MAP);
  dialog.update(dt, elapsed); sign.update(dt);
  document.getElementById('help').style.visibility = dialog.open || brawl.isOpen || state !== 'play' ? 'hidden' : 'visible';
  clockEl.style.visibility = state === 'title' ? 'hidden' : 'visible';   // the title screen has its own studio clock
  if (state === 'title') { // slow drift over the canal behind the title card
    camera = persp;
    const a = elapsed * 0.08;
    persp.position.set(3.6 + Math.sin(a) * 7, 4.2, 17 + Math.cos(a) * 1.5); persp.lookAt(3.0, 4.6, -1);
    setCeiling(false);
  } else updateCamera(dt);

  // "!" bubble over the player's head when something is inspectable
  const it = state === 'play' && !dialog.open && !brawl.isOpen && !P.seat && smokeT <= 0 && !smokePending ? (crew.nearest(P) || nearestTalk() || (crew.smash.phase === 'waiting' && Math.hypot(P.x - SOFA_DOM.x, P.z - SOFA_DOM.z) < 1.7 ? P : null)) : null;
  if (it) {
    tmp.set(P.x, 2.0, P.z).project(camera);
    const r = canvas.getBoundingClientRect();
    const hs = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--px'));
    prompt.place(r.left + (tmp.x * 0.5 + 0.5) * r.width - 7 * hs, r.top + (-tmp.y * 0.5 + 0.5) * r.height - 16 * hs, true);
  } else prompt.place(0, 0, false);

  const rawOutside = state === 'title' || P.z > -0.35;
  if (state === 'intro') { if (fade >= 0.99) shownOutside = rawOutside; }   // the walk-in already dips to black: swap while it's dark
  else if (rawOutside !== shownOutside && doorDir === 0) doorDir = state === 'title' ? 0 : 1;
  if (state === 'title') shownOutside = true;
  if (doorDir === 1) {
    thrFade = Math.min(1, thrFade + dt / 0.12);
    if (thrFade >= 1) { shownOutside = rawOutside; doorDir = -1; lastHit.delete('front'); snapCamera = true; }
  } else if (doorDir === -1) {
    thrFade = Math.max(0, thrFade - dt / 0.25);
    if (thrFade <= 0) doorDir = 0;
  }
  post.uniforms.uBlack.value = thrFade;
  const outside = shownOutside;
  for (const c of [ortho, persp]) { if (outside) c.layers.enable(1); else c.layers.disable(1); }
  scene.background = outside ? skyNow : VOID;
  if (insideNow === outside) { insideNow = !outside; timeDirty = true; }
  const pu = post.uniforms;
  pu.uInside.value += ((outside ? 0 : 1) - pu.uInside.value) * Math.min(1, dt * 4);
  // which room are we in? (doorways keep the last one)
  const rm = outside ? null : roomAt(P.x, P.z);
  if (rm && rm !== roomNow) {
    roomPrev = roomNow ?? rm; roomNow = rm;
    pu.uRoomB.value.copy(pu.uRoomMix.value > 0.5 ? pu.uRoomA.value : pu.uRoomB.value);
    pu.uRoomA.value.copy(roomVec(rm)); pu.uRoomMix.value = 0;
  }
  if (outside) roomNow = null;
  pu.uRoomMix.value = Math.min(1, pu.uRoomMix.value + dt * 3);
  // which toilet (if any) is Dominic in? 0 = none, 1 = left, 2 = right
  const wcIdx = ['wcL', 'wcR'].findIndex((n) => { const r = ROOMS.find((q) => q.name === n); return P.x > r.minX && P.x < r.maxX && P.z > r.minZ && P.z < r.maxZ; });
  pu.uInWc.value = state === 'title' ? 0 : wcIdx + 1;
  pu.uDim.value = 0;   // room dimming switched off (kept in the shader in case we want it back)
  camera.updateMatrixWorld();
  crew.drawBubbles(camera, canvas.getBoundingClientRect(), !outside && wcIdx < 0 && state !== 'title');
  pu.uInvVP.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
  pu.uVP.value.copy(pu.uInvVP.value).invert();
  camera.getWorldPosition(pu.uCamPos.value); camera.getWorldDirection(pu.uCamDir.value);
  pu.uOrtho.value = camera.isOrthographicCamera ? 1 : 0;
  pu.uRefl.value = TOUCH ? 0 : pu.uInside.value;   // floor reflections: desktop only
  CUT.on.value = camera === persp && state === 'play' && camT > 0.2 ? 1 : 0;
  CUT.a.value.copy(persp.position); CUT.b.value.set(P.x, 1.0, P.z);
  if (world.jukebox) {
    const jd = Math.hypot(P.x - world.jukebox.x, P.z - world.jukebox.z);
    music.el.volume = Math.max(0, Math.min(1, (outside ? 0 : 1) * (1.1 - jd / 16))) * 0.85;
    const pulse = music.playing ? 0.75 + 0.25 * Math.sin(elapsed * 7.5) : 0.55;
    world.jukebox.glow[0].color.setHSL(0.07 + (music.playing ? 0.04 * Math.sin(elapsed * 0.8) : 0), 1, 0.5 * pulse + 0.1);
    world.jukebox.glow[1].color.setHSL(0.13, 1, 0.45 * pulse + 0.15);
  }
  renderer.setRenderTarget(rt); renderer.render(scene, camera);
  renderer.setRenderTarget(null); renderer.render(postScene, postCam);
  nextFrame(frame);
}

addEventListener('resize', resize);
resize();
updateDaylight(nowShifted());
clock.update(nowShifted());
syncTimeUI(nowShifted());
nextFrame(frame);
window.__uv = { stats, P, world, scene, setHour(h) { const d = nowShifted(); d.setHours(0, 0, 0, 0); timeOffsetH = (d.getTime() + h * 3600e3 - Date.now()) / 3600e3; timeDirty = true; }, get el() { return lastEl; }, get state() { return state; }, get camT() { return camT; }, set camT(v) { setCamT(v); }, post, WORKERS, crew, brawl };  // debug handle
