// Procedural pixel-art textures. Everything is drawn at tiny resolutions and
// sampled with NearestFilter so it reads like GBA tiles wrapped onto PS1 polys.
import * as THREE from 'three';

let seed = 1337;
export const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
export const rr = (a, b) => a + rnd() * (b - a);
export const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

function shade(hex, amt) {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, amt);
  return '#' + c.getHexString();
}

function make(w, h, draw, { repeat = true, alpha = false } = {}) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  draw(g, w, h);
  const t = new THREE.CanvasTexture(cv);
  // linear + mipmaps: the shader (see pixelart.js) keeps texels crisp but anti-aliases their edges,
  // so 1-texel lines never pop in and out while the camera moves
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.userData.alpha = alpha;
  return t;
}

const px = (g, x, y, c) => { g.fillStyle = c; g.fillRect(x, y, 1, 1); };
const rect = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };

function noise(g, w, h, base, cols, density = 0.25) {
  rect(g, 0, 0, w, h, base);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rnd() < density) px(g, x, y, pick(cols));
}

function bricks(g, w, h, { bw = 8, bh = 4, mortar = '#6e5048', cols, burn = 0.15 }) {
  rect(g, 0, 0, w, h, mortar);
  for (let row = 0; row * bh < h; row++) {
    const off = row % 2 ? bw / 2 : 0;
    for (let x = -bw; x < w + bw; x += bw) {
      const c = pick(cols);
      const bx = x + off;
      rect(g, bx, row * bh, bw - 1, bh - 1, c);
      // a few darker / lighter pixels per brick
      for (let i = 0; i < 3; i++) px(g, bx + Math.floor(rnd() * (bw - 1)), row * bh + Math.floor(rnd() * (bh - 1)), shade(c, rnd() < 0.5 ? -0.06 : 0.05));
      if (rnd() < burn) rect(g, bx, row * bh, bw - 1, bh - 1, shade(c, -0.12));
      px(g, bx, row * bh, shade(c, 0.08));
    }
  }
}

// herringbone brick paving (Amsterdam streets): 2:1 bricks laid in a zig-zag, u = brick width in pixels
function herringbone(g, w, h, { u = 4, mortar, cols }) {
  rect(g, 0, 0, w, h, mortar);
  const hash = (a, b) => { const n = Math.sin(((a % 64) + 64) % 64 * 12.9898 + (((b % 64) + 64) % 64) * 78.233) * 43758.5453; return n - Math.floor(n); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = Math.floor(x / u), j = Math.floor(y / u), d = (((i - j) % 4) + 4) % 4;
    // d: 0/1 = left/right half of a lying brick, 3/2 = top/bottom half of a standing one
    const si = d === 1 ? i - 1 : i, sj = d === 2 ? j - 1 : j;
    const bx = (i - si) * u + (x % u), by = (j - sj) * u + (y % u);
    if (bx === 0 || by === 0) continue;                    // mortar joint
    const r = hash(si, sj), c = cols[Math.floor(r * cols.length)];
    px(g, x, y, rnd() < 0.12 ? shade(c, rnd() < 0.5 ? -0.04 : 0.035) : c);
  }
}

function grain(g, w, h, base, dark, light, horizontal = true) {
  rect(g, 0, 0, w, h, base);
  const n = horizontal ? h : w;
  for (let i = 0; i < n; i++) {
    if (rnd() < 0.35) {
      const c = rnd() < 0.6 ? dark : light;
      const len = Math.floor(rr(3, horizontal ? w : h));
      const s = Math.floor(rnd() * (horizontal ? w : h));
      for (let k = 0; k < len; k++) horizontal ? px(g, (s + k) % w, i, c) : px(g, i, (s + k) % h, c);
    }
  }
}

export function buildTextures() {
  const T = {};

  // ---------- floors ----------
  T.concrete = make(32, 32, (g, w, h) => {
    noise(g, w, h, '#c8c1b6', ['#c1baaf', '#cec7bc', '#c4bdb2'], 0.45);
    for (let i = 0; i < 6; i++) { // mottled polished patches
      const x = rnd() * w, y = rnd() * h, r = rr(2, 5);
      for (let yy = -r; yy <= r; yy++) for (let xx = -r; xx <= r; xx++)
        if (xx * xx + yy * yy < r * r && rnd() < 0.5) px(g, (x + xx + w) % w | 0, (y + yy + h) % h | 0, rnd() < 0.5 ? '#d0cac1' : '#b5afa6');
    }
  });
  T.terrazzo = make(32, 32, (g, w, h) => {
    rect(g, 0, 0, w, h, '#c79a86');
    for (let i = 0; i < 14; i++) rect(g, rnd() * w | 0, rnd() * h | 0, rr(3, 10) | 0, rr(2, 8) | 0, pick(['#d3aa96', '#b98875', '#cfa08f', '#bf9a8c', '#d6b7a6']));
    for (let i = 0; i < 80; i++) px(g, rnd() * w | 0, rnd() * h | 0, pick(['#e6cfc2', '#a77866', '#8f6b5e']));
  });
  // street paving, colours taken from the Lijnbaansgracht itself: muted, slightly mauve red-brown herringbone
  T.pavers = make(32, 32, (g, w, h) => herringbone(g, w, h, { mortar: '#6f5548', cols: ['#a0745e', '#977058', '#a87c65', '#916854', '#9c705c', '#a37962'] }));   // road: a touch lighter and sandier than the pavement
  T.sidewalk = make(32, 32, (g, w, h) => herringbone(g, w, h, { mortar: '#62463f', cols: ['#8a5a4e', '#925f53', '#82554a', '#98685a', '#875a50', '#8e6457'] }));   // pavement: the red-brown herringbone
  T.quay = make(32, 32, (g, w, h) => herringbone(g, w, h, { mortar: '#5e4c46', cols: ['#7a5b52', '#836358', '#71544c', '#8a6b5f', '#6c5048'] }));
  T.courtyardBricks = make(32, 32, (g, w, h) => bricks(g, w, h, { bw: 8, bh: 4, mortar: '#7a666a', cols: ['#8a6a70', '#7d5f66', '#94747a', '#83656b', '#735a60'], burn: 0.05 }));
  T.bikelane = make(32, 32, (g, w, h) => herringbone(g, w, h, { mortar: '#6f5548', cols: ['#9c705a', '#946c56', '#a47862', '#8e6652'] }));
  T.asphalt = make(16, 16, (g, w, h) => noise(g, w, h, '#5c5a5a', ['#545252', '#646262', '#5a5656'], 0.5));
  T.kerb = make(16, 8, (g, w, h) => { noise(g, w, h, '#8a8d8f', ['#7f8285', '#969a9c', '#7a7d80'], 0.4); rect(g, 0, h - 1, w, 1, '#5e6164'); });   // grey granite kerb
  T.sand = make(16, 16, (g, w, h) => noise(g, w, h, '#a08c6c', ['#958163', '#ab9877', '#8a765a', '#6d7a46'], 0.5));   // tree-pit sand, a few weeds
  T.grass = make(16, 16, (g, w, h) => noise(g, w, h, '#5f7d3a', ['#567234', '#6d8a44', '#4c6a2f', '#7a9a4e'], 0.6));
  T.water = make(32, 32, (g, w, h) => {
    // murky olive-brown canal water with grey sky reflections
    noise(g, w, h, '#4a4432', ['#433e2d', '#544d39', '#3e392a'], 0.4);
    for (let i = 0; i < 10; i++) { const x = rnd() * w | 0, y = rnd() * h | 0; rect(g, x, y, rr(2, 7) | 0, 1, pick(['#5e5845', '#686250', '#57513f'])); }
  });

  // ---------- walls ----------
  T.plaster = make(32, 32, (g, w, h) => noise(g, w, h, '#eeebe6', ['#e8e5df', '#f3f1ec', '#e4e0d9'], 0.3));
  T.plasterWarm = make(32, 32, (g, w, h) => noise(g, w, h, '#f1e2d2', ['#ead8c6', '#f5e9dc'], 0.3));
  T.courtWall = make(32, 32, (g, w, h) => { noise(g, w, h, '#ebe7e1', ['#e2ddd6', '#f2efea'], 0.3); });
  T.plinth = make(16, 16, (g, w, h) => noise(g, w, h, '#5d6264', ['#555a5c', '#666b6d'], 0.4));
  T.brickRed = make(32, 32, (g, w, h) => bricks(g, w, h, { bw: 8, bh: 3, mortar: '#8a6a60', cols: ['#9b5644', '#8e4e3f', '#a5604b', '#874a3c', '#93523f'] }));
  T.brickBrown = make(32, 32, (g, w, h) => bricks(g, w, h, { bw: 8, bh: 3, mortar: '#7d6458', cols: ['#8c5a48', '#835243', '#966250', '#7a4d40', '#a06a55'] }));
  T.brickOrange = make(32, 32, (g, w, h) => bricks(g, w, h, { bw: 8, bh: 3, mortar: '#9a7a68', cols: ['#b5674a', '#a85d43', '#bf7254', '#a2563d'] }));
  T.brickDark = make(32, 32, (g, w, h) => bricks(g, w, h, { bw: 8, bh: 3, mortar: '#4a3a3a', cols: ['#3a2a2c', '#422f31', '#33262a', '#4a3436'], burn: 0.05 }));
  T.brickPlum = make(32, 32, (g, w, h) => bricks(g, w, h, { bw: 8, bh: 3, mortar: '#5a4040', cols: ['#5e3236', '#6a3a3c', '#552c31', '#723f41'], burn: 0.05 }));
  T.bluestone = make(32, 32, (g, w, h) => {
    rect(g, 0, 0, w, h, '#4a4e52');
    for (let y = 0; y < h; y += 8) for (let x = (y / 8) % 2 ? -8 : 0; x < w; x += 16) {
      const c = pick(['#7a8086', '#71777d', '#80868b', '#6c7277']);
      rect(g, x + 1, y + 1, 15, 7, c);
      for (let i = 0; i < 10; i++) px(g, x + 1 + rnd() * 15 | 0, y + 1 + rnd() * 7 | 0, shade(c, rnd() < 0.5 ? -0.05 : 0.05));
    }
  });
  T.whitePaint = make(16, 16, (g, w, h) => noise(g, w, h, '#f2efe8', ['#e8e4dc', '#faf8f3'], 0.25));
  T.creamPaint = make(16, 16, (g, w, h) => noise(g, w, h, '#ece4d0', ['#e2d9c4', '#f2ecdb'], 0.25));

  // ---------- woods / stones / fabrics ----------
  T.beam = make(16, 16, (g, w, h) => grain(g, w, h, '#9a6a45', '#7d5236', '#b07c55'));
  T.lightWood = make(16, 16, (g, w, h) => grain(g, w, h, '#ddb98a', '#cba57a', '#e8c99c'));
  T.oak = make(16, 16, (g, w, h) => grain(g, w, h, '#b9834f', '#9e6c3f', '#c99766'));
  // white Carrara-ish marble with soft grey veins
  T.marble = make(32, 32, (g, w, h) => {
    noise(g, w, h, '#f1f0ed', ['#ebeae7', '#f6f5f3', '#e6e5e2'], 0.35);
    const vein = (x, y, len, col) => { for (let i = 0; i < len; i++) { px(g, ((x % w) + w) % w | 0, ((y % h) + h) % h | 0, col); x += rr(0.4, 1.2); y += rr(-1, 1); } };
    vein(0, 6, 40, '#b9bbbf'); vein(4, 20, 36, '#c9cbce'); vein(10, 28, 26, '#a9abb0'); vein(18, 2, 18, '#d3d4d6');
  });
  // jukebox front: record carousel window, speaker grille; the iPad's now-playing screen
  T.jukeWindow = make(16, 10, (g, w, h) => {
    rect(g, 0, 0, w, h, '#1c1214');
    for (let i = 0; i < 5; i++) { rect(g, 1 + i * 3, 3, 2, 5, '#3a3236'); px(g, 1 + i * 3, 5, '#c9c2b8'); px(g, 2 + i * 3, 4, '#8a8078'); }
    rect(g, 0, 0, w, 1, '#d6b46a'); rect(g, 0, h - 1, w, 1, '#d6b46a');
  });
  T.grille = make(12, 8, (g, w, h) => { rect(g, 0, 0, w, h, '#3a2416'); for (let x = 1; x < w; x += 2) rect(g, x, 0, 1, h, '#7a5634'); });
  T.ipad = make(12, 16, (g, w, h) => {
    rect(g, 0, 0, w, h, '#101014'); rect(g, 2, 2, 8, 8, '#2e7d4f'); rect(g, 3, 3, 6, 6, '#f2c230'); rect(g, 4, 4, 4, 4, '#c8302f');
    rect(g, 2, 11, 8, 1, '#e8e8e8'); rect(g, 2, 13, 8, 1, '#4a4a50'); rect(g, 2, 13, 3, 1, '#f2f2f2');
  });
  T.darkWood = make(16, 16, (g, w, h) => grain(g, w, h, '#3b3431', '#302a28', '#463e3a'));
  T.fence = make(16, 16, (g, w, h) => { grain(g, w, h, '#9b8a73', '#857560', '#ad9c84', false); for (let x = 0; x < w; x += 4) rect(g, x, 0, 1, h, '#6e604f'); });
  T.travertine = make(32, 32, (g, w, h) => {
    rect(g, 0, 0, w, h, '#dccdb5');
    for (let y = 0; y < h; y++) if (rnd() < 0.5) rect(g, rnd() * w | 0, y, rr(4, 18) | 0, 1, pick(['#d2c1a6', '#e4d7c2', '#cbb99c', '#e8dcc9']));
    for (let i = 0; i < 25; i++) px(g, rnd() * w | 0, rnd() * h | 0, '#b9a585');
  });
  T.boucle = make(16, 16, (g, w, h) => noise(g, w, h, '#f7f5f0', ['#eeebe4', '#fdfcf9', '#e7e3da'], 0.55));
  T.rug = make(16, 16, (g, w, h) => noise(g, w, h, '#ddd3c2', ['#d4c9b7', '#e5dccd'], 0.45));
  T.curtain = make(16, 16, (g, w, h) => { rect(g, 0, 0, w, h, '#b99c87'); for (let x = 0; x < w; x += 4) { rect(g, x, 0, 1, h, '#a58a76'); rect(g, x + 2, 0, 1, h, '#c8ad98'); } });
  T.cabinet = make(16, 16, (g, w, h) => { noise(g, w, h, '#3f3e3e', ['#3a3939', '#444343'], 0.3); rect(g, 0, 0, w, 1, '#2c2b2b'); rect(g, 0, 0, 1, h, '#2c2b2b'); });
  T.pinkLeather = make(8, 8, (g, w, h) => noise(g, w, h, '#d9b3a7', ['#d0a89c', '#e3c0b5'], 0.4));
  T.mesh = make(8, 8, (g, w, h) => { rect(g, 0, 0, w, h, '#2b2b2e'); for (let y = 0; y < h; y += 2) for (let x = (y / 2) % 2; x < w; x += 2) px(g, x, y, '#3a3a3e'); });
  T.paperCord = make(8, 8, (g, w, h) => { rect(g, 0, 0, w, h, '#c9b48a'); for (let y = 0; y < h; y += 2) rect(g, 0, y, w, 1, '#b39d74'); });
  T.leaves = make(16, 16, (g, w, h) => noise(g, w, h, '#3e6b34', ['#35602d', '#4b7d3f', '#2d5226', '#5a8c49'], 0.7));
  T.leavesLight = make(16, 16, (g, w, h) => noise(g, w, h, '#5f8a3e', ['#567f37', '#6d9a49', '#4a7231', '#7fae56'], 0.7));
  T.bark = make(8, 16, (g, w, h) => grain(g, w, h, '#4f4a3e', '#3d392f', '#66614f', false));   // mossy grey-brown plane-tree bark
  T.potWhite = make(16, 16, (g, w, h) => noise(g, w, h, '#e5e0d6', ['#d6d0c4', '#c9c2b5', '#efebe4'], 0.4));
  T.potTerracotta = make(8, 8, (g, w, h) => noise(g, w, h, '#b7654a', ['#a95b42', '#c27155'], 0.4));
  T.potRed = make(8, 8, (g, w, h) => noise(g, w, h, '#b23a3a', ['#a53333', '#c04444'], 0.3));
  T.roof = make(16, 16, (g, w, h) => { rect(g, 0, 0, w, h, '#4d4040'); for (let y = 0; y < h; y += 4) { rect(g, 0, y, w, 1, '#3a3030'); for (let x = (y / 4) % 2 ? 2 : 0; x < w; x += 4) px(g, x, y + 1, '#5a4c4a'); } });
  T.darkCap = make(8, 8, (g, w, h) => noise(g, w, h, '#181414', ['#141010', '#1c1818'], 0.3));

  // ---------- doors & windows ----------
  T.blackDoor = make(16, 32, (g, w, h) => {
    rect(g, 0, 0, w, h, '#1d2221');
    rect(g, 2, 2, 12, 12, '#262c2b'); rect(g, 2, 17, 12, 13, '#262c2b');
    rect(g, 3, 3, 10, 10, '#1a1f1e'); rect(g, 3, 18, 10, 11, '#1a1f1e');
    rect(g, 12, 15, 2, 1, '#c8a850'); // brass handle
  });
  T.ornateDoor = make(32, 32, (g, w, h) => {
    rect(g, 0, 0, w, h, '#1c1e20');
    for (const x0 of [2, 17]) {
      rect(g, x0, 2, 13, 20, '#14171a');
      for (let k = 0; k < 3; k++) { // arched glass panes
        const x = x0 + 1 + k * 4;
        rect(g, x, 5, 3, 15, '#c9d6dc'); rect(g, x + 1, 4, 1, 1, '#c9d6dc');
        rect(g, x, 12, 3, 1, '#9fb0b8');
      }
      rect(g, x0 + 1, 24, 11, 6, '#24282b');
    }
    rect(g, 15, 0, 2, h, '#0f1112');
  });
  T.panelDoorWhite = make(16, 32, (g, w, h) => {
    rect(g, 0, 0, w, h, '#f1ede6');
    for (const [y, hh] of [[2, 12], [17, 13]]) { rect(g, 2, y, 12, hh, '#e3ddd3'); rect(g, 3, y + 1, 10, hh - 2, '#f4f0ea'); }
    rect(g, 12, 16, 2, 1, '#9a9a9a');
  });
  const windowTex = (cols, rows, frame, glass, glass2, bars = '#e9e6df') => make(32, 48, (g, w, h) => {
    rect(g, 0, 0, w, h, frame);
    const ix = 2, iy = 2, iw = w - 4, ih = h - 4;
    for (let y = 0; y < ih; y++) rect(g, ix, iy + y, iw, 1, y < ih * 0.45 ? glass : glass2);
    for (let i = 0; i < 12; i++) { const y = iy + rnd() * ih | 0; rect(g, ix + rnd() * iw | 0, y, rr(2, 6) | 0, 1, shade(glass, 0.12)); }
    for (let c = 1; c < cols; c++) rect(g, ix + Math.round(c * iw / cols), iy, 1, ih, bars);
    for (let r = 1; r < rows; r++) rect(g, ix, iy + Math.round(r * ih / rows), iw, 1, bars);
    rect(g, 0, h * 0.5 | 0, w, 2, frame);
  });
  T.winWhite6 = windowTex(2, 6, '#ecebe6', '#7d929a', '#506169');
  T.winWhite4 = windowTex(2, 4, '#ecebe6', '#8ea2a9', '#5b6d74');
  T.winBlack = windowTex(2, 6, '#1f2423', '#7f939b', '#4e5f66', '#2a302f');
  T.winCream = windowTex(2, 4, '#e7dfc9', '#86999f', '#53646a');

  // ---------- screens / props ----------
  T.screen = make(16, 10, (g, w, h) => { rect(g, 0, 0, w, h, '#14181c'); rect(g, 1, 1, w - 2, h - 2, '#1e262e'); for (let i = 0; i < 4; i++) rect(g, 2, 2 + i * 2, rr(4, 12) | 0, 1, '#2d3a46'); });
  T.screenOn = make(16, 10, (g, w, h) => { // a 3D viewport, naturally
    rect(g, 0, 0, w, h, '#1a1d22'); rect(g, 1, 1, w - 2, h - 2, '#3b4250');
    rect(g, 1, 1, 3, h - 2, '#2a2f38'); rect(g, w - 4, 1, 3, h - 2, '#2a2f38');
    rect(g, 7, 3, 3, 4, '#c7a46a'); rect(g, 6, 6, 5, 1, '#7a8598'); px(g, 8, 2, '#e9d3a6');
  });
  T.tvMeeting = make(32, 18, (g, w, h) => { rect(g, 0, 0, w, h, '#101214'); rect(g, 1, 1, w - 2, h - 2, '#262c33'); for (let i = 0; i < 9; i++) px(g, rnd() * w | 0, rnd() * h | 0, '#3b434d'); });
  // generic platform-fighter screen: floating stage, two little fighters mid-brawl, damage counters
  T.tvSmash = make(48, 27, (g, w, h) => {
    for (let y = 0; y < h; y++) rect(g, 0, y, w, 1, y < 8 ? '#1b2b6b' : y < 15 ? '#3657a8' : '#6a8fd8');
    for (let i = 0; i < 14; i++) px(g, rnd() * w | 0, rnd() * 10 | 0, '#cfe0ff');
    rect(g, 10, 17, 28, 2, '#8a8f99'); rect(g, 12, 19, 24, 2, '#5c606a'); rect(g, 15, 21, 18, 1, '#3e414a');
    rect(g, 13, 11, 7, 1, '#c9ccd4'); rect(g, 28, 11, 7, 1, '#c9ccd4'); rect(g, 21, 7, 6, 1, '#c9ccd4');
    rect(g, 16, 13, 2, 4, '#e8443a'); rect(g, 16, 12, 2, 1, '#ffd2b0'); rect(g, 18, 14, 2, 1, '#e8443a');
    rect(g, 30, 7, 2, 4, '#3aa0e8'); rect(g, 30, 6, 2, 1, '#ffd2b0'); rect(g, 28, 8, 2, 1, '#3aa0e8');
    px(g, 24, 9, '#fff6a0'); px(g, 25, 8, '#fff6a0'); px(g, 23, 10, '#ffe060');
    rect(g, 6, 23, 12, 4, '#1a1a1a'); rect(g, 30, 23, 12, 4, '#1a1a1a');
    rect(g, 7, 24, 3, 2, '#e8443a'); rect(g, 11, 24, 6, 2, '#ffffff'); rect(g, 31, 24, 3, 2, '#3aa0e8'); rect(g, 35, 24, 6, 2, '#ffb030');
  });

  // ---------- what people are working on: the monitors flick between these ----------
  const W = 32, Hh = 20;
  const ui = (g, bg = '#2b2f36', bar = '#1c1f24') => { rect(g, 0, 0, W, Hh, bg); rect(g, 0, 0, W, 2, bar); for (let i = 0; i < 4; i++) px(g, 1 + i * 2, 0, pick(['#8a8f99', '#5c616b'])); };
  T.work = [
    make(W, Hh, (g) => { // 3D viewport: grid, a selected object with an orange outline, outliner on the right
      ui(g, '#3d424b'); for (let x = 2; x < 24; x += 3) rect(g, x, 3, 1, 16, '#454b55'); for (let y = 4; y < 19; y += 3) rect(g, 1, y, 23, 1, '#454b55');
      rect(g, 9, 7, 7, 7, '#9aa3b2'); rect(g, 9, 7, 7, 1, '#f08a24'); rect(g, 9, 13, 7, 1, '#f08a24'); rect(g, 9, 7, 1, 7, '#f08a24'); rect(g, 15, 7, 1, 7, '#f08a24'); rect(g, 11, 9, 3, 3, '#c7ceda');
      rect(g, 25, 2, 7, 18, '#2a2e35'); for (let i = 0; i < 6; i++) rect(g, 26, 4 + i * 2, rr(3, 6) | 0, 1, i === 2 ? '#f08a24' : '#7d838d');
    }),
    make(W, Hh, (g) => { // code editor
      ui(g, '#1e1f26', '#15161b'); rect(g, 0, 2, 5, 18, '#18191f');
      for (let y = 3; y < 19; y++) { const ind = (y * 7) % 4 * 2; rect(g, 6 + ind, y, rr(3, 9) | 0, 1, pick(['#c678dd', '#61afef', '#98c379', '#e5c07b', '#abb2bf', '#abb2bf'])); if (rnd() < 0.5) rect(g, 6 + ind + 10, y, rr(2, 8) | 0, 1, pick(['#abb2bf', '#56b6c2', '#e06c75'])); }
    }),
    make(W, Hh, (g) => { // node editor: boxes and noodles
      ui(g, '#2f3238'); for (let x = 0; x < W; x += 4) for (let y = 3; y < Hh; y += 4) px(g, x, y, '#383c43');
      const nodes = [[2, 4, '#4a6fa5'], [2, 12, '#6a4aa5'], [13, 7, '#3f8f5a'], [23, 5, '#a5604a'], [23, 13, '#4a6fa5']];
      for (const [x, y, c] of nodes) { rect(g, x, y, 7, 6, '#4b4f57'); rect(g, x, y, 7, 1, c); }
      for (const [a, b] of [[0, 2], [1, 2], [2, 3], [2, 4]]) { const [x0, y0] = nodes[a], [x1, y1] = nodes[b]; for (let t = 0; t <= 1; t += 0.08) px(g, x0 + 7 + (x1 - x0 - 7) * t | 0, y0 + 3 + (y1 - y0) * (t * t * (3 - 2 * t)) | 0, '#d6c86a'); }
    }),
    make(W, Hh, (g) => { // render in progress: finished buckets + noisy unfinished tiles
      ui(g, '#111214'); const sky = ['#5b7fb0', '#6f90bd', '#87a6cc'];
      for (let ty = 0; ty < 3; ty++) for (let tx = 0; tx < 4; tx++) { const done = ty * 4 + tx < 7; const x = tx * 8, y = 2 + ty * 6;
        if (done) { rect(g, x, y, 8, 6, ty === 2 ? '#7a5a40' : sky[ty]); if (ty === 1 && tx % 2) rect(g, x + 2, y + 2, 4, 4, '#d9d2c4'); }
        else for (let i = 0; i < 10; i++) px(g, x + rnd() * 8 | 0, y + rnd() * 6 | 0, '#3a3d44'); }
      rect(g, 7 * 8 % 32, 2 + 6, 8, 1, '#f2c14e');
    }),
    make(W, Hh, (g) => { // game engine level: sky, terrain, a building, the content browser
      ui(g, '#1b1c1f'); rect(g, 0, 2, W, 9, '#7fb0e0'); rect(g, 0, 8, W, 3, '#a9cbe9'); rect(g, 0, 11, W, 4, '#5f8a3e'); rect(g, 12, 6, 6, 6, '#c9c2b6'); rect(g, 13, 8, 2, 2, '#4a5260');
      rect(g, 0, 15, W, 5, '#26282c'); for (let i = 0; i < 6; i++) rect(g, 1 + i * 5, 16, 4, 3, pick(['#5e6a7d', '#7b5e4a', '#4f7a5a', '#8a8f99']));
    }),
    make(W, Hh, (g) => { // video timeline
      ui(g, '#232428'); rect(g, 6, 2, 20, 9, '#0d0e10'); rect(g, 8, 3, 16, 7, '#4b6f8f'); rect(g, 8, 8, 16, 2, '#2f3f2a');
      for (let r = 0; r < 4; r++) { let x = 1; while (x < W - 2) { const w = rr(3, 9) | 0; rect(g, x, 12 + r * 2, w - 1, 1, pick(['#4d7cc7', '#7c4dc7', '#3fa37a', '#c7a04d'])); x += w; } }
      rect(g, 15, 11, 1, 9, '#e04a3a');
    }),
    make(W, Hh, (g) => { // design board: frames on a light canvas
      ui(g, '#e9e9ec', '#d0d0d6'); rect(g, 0, 2, 4, 18, '#f7f7f9');
      for (const [x, y, w, h, c] of [[6, 4, 9, 6, '#ffffff'], [17, 4, 12, 6, '#ffffff'], [6, 12, 6, 6, '#ffffff'], [14, 12, 15, 6, '#ffffff']]) { rect(g, x, y, w, h, c); rect(g, x + 1, y + 1, w - 2, 2, pick(['#3a6ea5', '#e85d8a', '#f2c14e', '#5fc6c9'])); rect(g, x + 1, y + 4, w - 4, 1, '#c8c8cf'); }
      rect(g, 17, 5, 1, 1, '#ff4d8a');
    }),
    make(W, Hh, (g) => { // team chat
      ui(g, '#f4f4f6', '#3f0e40'); rect(g, 0, 2, 7, 18, '#3f0e40'); for (let i = 0; i < 6; i++) rect(g, 1, 4 + i * 2, rr(3, 5) | 0, 1, i === 1 ? '#ffffff' : '#a98fa9');
      for (let i = 0; i < 5; i++) { const y = 4 + i * 3; rect(g, 9, y, 2, 2, pick(['#e8a33d', '#3da0e8', '#e85d5d', '#5dbb63'])); rect(g, 12, y, rr(6, 18) | 0, 1, '#2b2b2b'); rect(g, 12, y + 1, rr(4, 14) | 0, 1, '#8a8a90'); }
    }),
    make(W, Hh, (g) => { // terminal: a render farm log scrolling by
      rect(g, 0, 0, W, Hh, '#0c0f0c'); for (let y = 1; y < Hh - 1; y++) rect(g, 1, y, rr(5, 28) | 0, 1, rnd() < 0.15 ? '#e5c07b' : '#5fd068'); rect(g, 1, Hh - 2, 2, 1, '#e8e8e8');
    }),
    make(W, Hh, (g) => { // texture painting
      ui(g, '#2e2e30'); rect(g, 0, 2, 3, 18, '#232325'); for (let i = 0; i < 6; i++) px(g, 1, 3 + i * 2, '#9a9a9e');
      rect(g, 5, 3, 20, 16, '#8a6a52'); for (let i = 0; i < 40; i++) px(g, 5 + rnd() * 20 | 0, 3 + rnd() * 16 | 0, pick(['#9c7a5e', '#7a5a44', '#a5866a']));
      for (let i = 0; i < 8; i++) px(g, 10 + i, 9 + Math.round(Math.sin(i) * 2), '#c84a3a');
      rect(g, 26, 3, 6, 6, '#c84a3a'); rect(g, 26, 10, 6, 1, '#7a7a7e'); rect(g, 26, 12, 4, 1, '#7a7a7e');
    }),
    make(W, Hh, (g) => { // point cloud / scan in a dark viewer
      ui(g, '#0f1218'); for (let i = 0; i < 160; i++) { const x = rnd() * W | 0, y = 3 + (rnd() * rnd()) * 16 | 0; px(g, x, Hh - 1 - (y - 3), pick(['#4f8fd0', '#6fc0e0', '#d0d6e0', '#8a6fd0'])); }
    }),
    make(W, Hh, (g) => { // spreadsheet / planning
      ui(g, '#ffffff', '#1f7a46'); for (let y = 3; y < Hh; y += 2) rect(g, 0, y, W, 1, '#e3e6e8'); for (let x = 6; x < W; x += 6) rect(g, x, 2, 1, 18, '#e3e6e8');
      for (let y = 4; y < Hh - 1; y += 2) for (let x = 1; x < W; x += 6) if (rnd() < 0.7) rect(g, x, y, rr(2, 5) | 0, 1, x < 6 ? '#3a3a3a' : '#7a7a80');
      rect(g, 13, 8, 5, 1, '#f2c14e');
    }),
  ];
  // PC power-up frames: a light flash, the boot logo, then the desktop
  T.flash = make(4, 4, (g, w, h) => rect(g, 0, 0, w, h, '#c9d2dc'), { repeat: false });
  T.boot = make(W, Hh, (g) => { rect(g, 0, 0, W, Hh, '#050608'); rect(g, 13, 6, 3, 3, '#3a8ee6'); rect(g, 16, 6, 3, 3, '#3a8ee6'); rect(g, 13, 9, 3, 3, '#3a8ee6'); rect(g, 16, 9, 3, 3, '#3a8ee6'); for (let i = 0; i < 5; i++) px(g, 13 + i, 15, i % 2 ? '#8a8f99' : '#e8e8e8'); });
  T.desktop = make(W, Hh, (g) => { for (let y = 0; y < Hh; y++) rect(g, 0, y, W, 1, y < 10 ? '#2f5d9a' : '#3f73b5'); rect(g, 6, 9, 22, 6, '#5a8fd0'); for (let i = 0; i < 4; i++) { rect(g, 1, 1 + i * 4, 2, 2, '#e8e8e8'); } rect(g, 0, Hh - 2, W, 2, '#1c2430'); rect(g, 1, Hh - 2, 2, 2, '#3a8ee6'); });
  T.keyboardLight = make(8, 4, (g, w, h) => { rect(g, 0, 0, w, h, '#d9dadd'); for (let y = 0; y < h; y++) for (let x = y % 2; x < w; x += 2) px(g, x, y, '#f4f4f6'); });
  T.keyboard = make(8, 4, (g, w, h) => { rect(g, 0, 0, w, h, '#2b2b2b'); for (let y = 0; y < h; y++) for (let x = y % 2; x < w; x += 2) px(g, x, y, '#4a4a4a'); });
  T.art1 = make(12, 16, (g, w, h) => { rect(g, 0, 0, w, h, '#1d2a4a'); rect(g, 2, 3, 8, 9, '#e85d8a'); rect(g, 4, 5, 5, 5, '#f2c14e'); rect(g, 3, 12, 6, 2, '#5fc6c9'); });
  T.art2 = make(12, 16, (g, w, h) => { rect(g, 0, 0, w, h, '#efe8da'); rect(g, 2, 2, 8, 12, '#3a6ea5'); rect(g, 3, 4, 5, 3, '#ffffff'); rect(g, 4, 9, 4, 4, '#c94b3b'); });
  T.art3 = make(12, 16, (g, w, h) => { rect(g, 0, 0, w, h, '#2f2f2f'); for (let i = 0; i < 6; i++) rect(g, 1 + i * 2, 2 + (i % 3) * 3, 2, 8, pick(['#e84a5f', '#ff847c', '#feceab', '#99b898'])); });
  T.sign = make(64, 16, (g, w, h) => { rect(g, 0, 0, w, h, '#1d1d1f'); }); // filled by text later
  T.tiles = make(16, 16, (g, w, h) => { rect(g, 0, 0, w, h, '#b9bcbc'); for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) { rect(g, x, y, 3, 3, pick(['#e8eaea', '#e2e4e4', '#eceeee'])); } });
  T.wcWall = make(16, 16, (g, w, h) => { noise(g, w, h, '#eef0ee', ['#e6e8e6', '#f6f7f6'], 0.25); for (let y = 0; y < 8; y += 4) rect(g, 0, h - 1 - y, w, 1, '#cfd3d2'); });
  T.cyanFabric = make(16, 16, (g, w, h) => noise(g, w, h, '#3a9e80', ['#348f74', '#45ad8d', '#2f8569'], 0.55));
  T.greyFabric = make(8, 8, (g, w, h) => noise(g, w, h, '#6d6f74', ['#64666b', '#76787d'], 0.5));
  T.blueFabric = make(8, 8, (g, w, h) => noise(g, w, h, '#355a8c', ['#2f5281', '#3c6497'], 0.5));
  T.leather = make(8, 8, (g, w, h) => noise(g, w, h, '#1f1d1c', ['#2a2726', '#171515'], 0.3));
  T.mirror = make(8, 12, (g, w, h) => { rect(g, 0, 0, w, h, '#9fb6c0'); rect(g, 1, 1, 2, 6, '#d9e7ec'); rect(g, 4, 2, 1, 3, '#cbdde3'); });
  T.oakFloorFrame = make(8, 8, (g, w, h) => grain(g, w, h, '#a8784a', '#8f643c', '#b98a5a'));
  // soft wall-base shadow strip (dark at u=0, fading out), dithered in 4 steps
  T.ao = make(16, 4, (g, w, h) => {
    const id = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const a = Math.max(0, 1 - x / (w - 1)); const q = Math.round(a * a * 4) / 4;
      const i = (y * w + x) * 4; id.data[i] = 30; id.data[i + 1] = 20; id.data[i + 2] = 15; id.data[i + 3] = q * 255;
    }
    g.putImageData(id, 0, 0);
  }, { repeat: false, alpha: true });
  T.lamp = make(8, 8, (g, w, h) => { rect(g, 0, 0, w, h, '#f6efe2'); });

  // soft blob shadow (alpha), dithered so it stays pixel-crisp
  T.blob = make(16, 16, (g, w, h) => {
    const id = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (x + 0.5) / w * 2 - 1, dy = (y + 0.5) / h * 2 - 1;
      const d = Math.min(1, Math.sqrt(dx * dx + dy * dy));
      const a = d > 0.95 ? 0 : (1 - d) * 0.9;
      const i = (y * w + x) * 4; id.data[i] = id.data[i + 1] = id.data[i + 2] = 20; id.data[i + 3] = Math.round(Math.min(1, a * 1.4) * 4) / 4 * 140;
    }
    g.putImageData(id, 0, 0);
  }, { repeat: false, alpha: true });
  // sun patch thrown through window panes onto the floor
  T.sunPatch = make(16, 16, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    rect(g, 1, 1, 6, 6, 'rgba(255,235,190,0.9)'); rect(g, 9, 1, 6, 6, 'rgba(255,235,190,0.9)');
    rect(g, 1, 9, 6, 6, 'rgba(255,235,190,0.9)'); rect(g, 9, 9, 6, 6, 'rgba(255,235,190,0.9)');
  }, { repeat: false, alpha: true });
  // warm glow for wall sconces
  T.glow = make(16, 16, (g, w, h) => {
    const id = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (x + 0.5) / w * 2 - 1, dy = (y + 0.5) / h * 2 - 1;
      const d = Math.min(1, Math.sqrt(dx * dx * 1.6 + dy * dy * 0.5));
      const a = Math.round((1 - d) * 4) / 4;
      const i = (y * w + x) * 4; id.data[i] = 255; id.data[i + 1] = 196; id.data[i + 2] = 120; id.data[i + 3] = a * 255;
    }
    g.putImageData(id, 0, 0);
  }, { repeat: false, alpha: true });

  return T;
}

// Writes text onto a small canvas texture (for signs, house numbers), thresholded to hard pixels.
export function textTexture(text, { w = 64, h = 16, bg = '#1d1d1f', fg = '#f2efe8', font = 'bold 10px monospace', border } = {}) {
  return make(w, h, (g) => {
    const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h;
    const tg = tmp.getContext('2d');
    tg.fillStyle = '#fff'; tg.font = font; tg.textAlign = 'center'; tg.textBaseline = 'middle';
    tg.fillText(text, w / 2, h / 2 + 1);
    const id = tg.getImageData(0, 0, w, h);
    rect(g, 0, 0, w, h, bg);
    if (border) { rect(g, 0, 0, w, 1, border); rect(g, 0, h - 1, w, 1, border); rect(g, 0, 0, 1, h, border); rect(g, w - 1, 0, 1, h, border); }
    g.fillStyle = fg;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (id.data[(y * w + x) * 4 + 3] > 110) g.fillRect(x, y, 1, 1);
  }, { repeat: false });
}
