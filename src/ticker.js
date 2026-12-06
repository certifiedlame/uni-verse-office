// The LED ticker on the back wall: a horizontal dot-matrix display that scrolls random things people in the office say.
// Text is drawn into a tiny 1-bit "matrix" canvas, then every matrix pixel becomes a round LED on the texture.
import * as THREE from 'three';

const COLS = 128, ROWS = 11, DOT = 4;            // matrix size, texture pixels per LED
const ON = '#ffb02e', OFF = '#2a1606';            // amber LEDs, and the faint unlit ones

export function createTicker() {
  const cv = document.createElement('canvas'); cv.width = COLS * DOT; cv.height = ROWS * DOT;
  const g = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;

  // the message strip: rendered once per message at matrix resolution, then scrolled through
  const strip = document.createElement('canvas'), sg = strip.getContext('2d', { willReadFrequently: true });
  let bits = null, stripW = 0, x = 0, acc = 0, lastCol = -1;
  const api = { texture: tex, source: () => 'UNI_VERSE  *  SENSORY S(T)IMULATION SINCE 2019 (B.C.)' };

  function next() {
    const text = '     ' + api.source() + '     *';
    sg.font = 'bold 10px Verdana, Tahoma, sans-serif';
    stripW = Math.ceil(sg.measureText(text).width) + 2;
    strip.width = stripW; strip.height = ROWS;
    sg.font = 'bold 10px Verdana, Tahoma, sans-serif'; sg.textBaseline = 'top';
    sg.fillStyle = '#000'; sg.fillRect(0, 0, stripW, ROWS);
    sg.fillStyle = '#fff'; sg.fillText(text, 0, 0);
    const d = sg.getImageData(0, 0, stripW, ROWS).data;
    bits = new Uint8Array(stripW * ROWS);
    for (let i = 0; i < bits.length; i++) bits[i] = d[i * 4] > 110 ? 1 : 0;    // hard threshold: crisp LED letters
    x = -COLS;                                                                    // start off the right edge
  }

  function draw() {
    g.fillStyle = '#0b0603'; g.fillRect(0, 0, cv.width, cv.height);
    for (let cy = 0; cy < ROWS; cy++) for (let cx = 0; cx < COLS; cx++) {
      const sx = cx + x, on = sx >= 0 && sx < stripW && bits[cy * stripW + sx];
      g.fillStyle = on ? ON : OFF;
      g.fillRect(cx * DOT + 0.5, cy * DOT + 0.5, DOT - 1, DOT - 1);
    }
    tex.needsUpdate = true;
  }

  api.update = (dt) => {
    if (!bits) next();
    acc += dt * 26;                                   // LEDs per second
    while (acc >= 1) { acc -= 1; x++; if (x > stripW) next(); }
    if (x !== lastCol) { lastCol = x; draw(); }
  };
  return api;
}
