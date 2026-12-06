// Pixel HUD: everything is drawn into small canvases with thresholded text,
// then upscaled with nearest-neighbour so it looks like a handheld screen.
const FONT = 'bold 10px "Trebuchet MS", Verdana, sans-serif';
const FONT_SMALL = 'bold 8px Verdana, sans-serif';

const scratch = document.createElement('canvas');
scratch.width = 512; scratch.height = 32;
const sg = scratch.getContext('2d', { willReadFrequently: true });

// draw hard-edged text at (x, y) with optional drop shadow (LeafGreen style)
export function pixelText(g, text, x, y, color, shadow, font = FONT) {
  sg.clearRect(0, 0, scratch.width, scratch.height);
  sg.font = font; sg.textBaseline = 'top'; sg.fillStyle = '#fff';
  sg.fillText(text, 0, 2);
  const w = Math.min(scratch.width, Math.ceil(sg.measureText(text).width) + 2);
  const id = sg.getImageData(0, 0, w, 16).data;
  const plot = (ox, oy, c) => {
    g.fillStyle = c;
    for (let yy = 0; yy < 16; yy++) for (let xx = 0; xx < w; xx++) if (id[(yy * w + xx) * 4 + 3] > 120) g.fillRect(x + xx + ox, y + yy - 2 + oy, 1, 1);
  };
  if (shadow) { plot(1, 0, shadow); plot(0, 1, shadow); plot(1, 1, shadow); }
  plot(0, 0, color);
  return w;
}
export function measure(text, font = FONT) { sg.font = font; return Math.ceil(sg.measureText(text).width); }

function makeCanvas(id, w, h) {
  const c = document.getElementById(id); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  return [c, g];
}

// Classic red/blue framed text box
export class Dialog {
  constructor() {
    [this.cv, this.g] = makeCanvas('dialog', 240, 48);
    this.open = false; this.lines = []; this.page = 0; this.shown = 0; this.onBlip = null;
  }
  show(lines) { this.lines = lines; this.page = 0; this.shown = 0; this.open = true; this.cv.style.display = 'block'; }
  close() { this.open = false; this.cv.style.display = 'none'; }
  get pageText() { return [this.lines[this.page * 2] ?? '', this.lines[this.page * 2 + 1] ?? '']; }
  advance() {
    const total = this.pageText.join('').length;
    if (this.shown < total) { this.shown = total; return; }
    if ((this.page + 1) * 2 < this.lines.length) { this.page++; this.shown = 0; } else this.close();
  }
  update(dt, t) {
    if (!this.open) return;
    const before = Math.floor(this.shown);
    this.shown = Math.min(this.shown + dt * 45, this.pageText.join('').length);
    if (Math.floor(this.shown) !== before && Math.floor(this.shown) % 3 === 0 && this.onBlip) this.onBlip();
    const g = this.g, W = 240, H = 48;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#383838'; g.fillRect(1, 1, W - 2, H - 2);
    g.fillStyle = '#e05a3a'; g.fillRect(2, 2, W - 4, H - 4);   // red frame (LeafGreen-ish)
    g.fillStyle = '#f8f8f8'; g.fillRect(4, 4, W - 8, H - 8);
    g.fillStyle = '#6890c8'; g.fillRect(5, 5, W - 10, 1); g.fillRect(5, H - 6, W - 10, 1); g.fillRect(5, 5, 1, H - 10); g.fillRect(W - 6, 5, 1, H - 10);
    let left = Math.floor(this.shown);
    const [a, b] = this.pageText;
    pixelText(g, a.slice(0, left), 12, 10, '#404040', '#d0d0c8'); left -= a.length;
    if (left > 0) pixelText(g, b.slice(0, left), 12, 26, '#404040', '#d0d0c8');
    if (this.shown >= (a + b).length && Math.floor(t * 3) % 2 === 0) { // blinking arrow
      g.fillStyle = '#e05a3a'; g.fillRect(W - 17, 36, 7, 1); g.fillRect(W - 16, 37, 5, 1); g.fillRect(W - 15, 38, 3, 1); g.fillRect(W - 14, 39, 1, 1);
    }
  }
}

// Location sign that slides down when entering an area
export class LocationSign {
  constructor() { [this.cv, this.g] = makeCanvas('loc', 120, 20); this.t = 99; this.name = ''; }
  show(name) { if (name === this.name && this.t < 3) return; this.name = name; this.t = 0; this.draw(); }
  draw() {
    const g = this.g, W = 120, H = 20;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#5a3a22'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#c89858'; g.fillRect(1, 1, W - 2, H - 2);
    g.fillStyle = '#e8c890'; g.fillRect(3, 3, W - 6, H - 6);
    g.fillStyle = '#b07840'; g.fillRect(3, H - 4, W - 6, 1);
    const w = measure(this.name, FONT_SMALL);
    pixelText(g, this.name, Math.round((W - w) / 2), 6, '#4a2a12', '#d8b070', FONT_SMALL);
  }
  update(dt) {
    this.t += dt;
    const t = this.t;
    const y = t < 0.3 ? -1 + t / 0.3 : t < 2.6 ? 0 : t < 2.9 ? -(t - 2.6) / 0.3 : -1.2;
    this.cv.style.transform = `translateY(${y * 110}%)`;
  }
}

// Clock + date badge (real time)
export class Clock {
  constructor() { [this.cv, this.g] = makeCanvas('clock', 64, 26); this.last = ''; }
  update(now) {
    const hh = String(now.getHours()).padStart(2, '0'), mm = String(now.getMinutes()).padStart(2, '0');
    const day = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][now.getDay()];
    const colon = now.getSeconds() % 2 ? ':' : ' ';
    const key = day + hh + colon + mm;
    if (key === this.last) return; this.last = key;
    const g = this.g; g.clearRect(0, 0, 64, 26);
    g.fillStyle = '#283848'; g.fillRect(0, 0, 64, 26);
    g.fillStyle = '#f8f8f8'; g.fillRect(1, 1, 62, 24);
    g.fillStyle = '#283848'; g.fillRect(2, 2, 60, 22);
    pixelText(g, day, 6, 5, '#f8d878', '#000', FONT_SMALL);
    pixelText(g, hh + colon + mm, 6, 14, '#f8f8f8', '#000', FONT_SMALL);
    pixelText(g, 'AMS', 40, 5, '#88b8e8', '#000', FONT_SMALL);
  }
}

// Little "!" bubble shown over the player when something can be inspected
export class Prompt {
  constructor() { [this.cv, this.g] = makeCanvas('prompt', 14, 16); this.draw(); }
  draw() {
    const g = this.g;
    g.fillStyle = '#383838'; g.fillRect(0, 0, 14, 12); g.fillRect(5, 12, 4, 2); g.fillRect(6, 14, 2, 1);
    g.fillStyle = '#f8f8f8'; g.fillRect(1, 1, 12, 10); g.fillRect(6, 11, 2, 2);
    g.fillStyle = '#e05a3a'; g.fillRect(6, 2, 2, 5); g.fillRect(6, 8, 2, 2);
  }
  place(x, y, visible) {
    this.cv.style.display = visible ? 'block' : 'none';
    if (visible) { this.cv.style.left = x + 'px'; this.cv.style.top = y + 'px'; }
  }
}
