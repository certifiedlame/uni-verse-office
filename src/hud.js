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
  const id = sg.getImageData(0, 0, w, 24).data;
  const plot = (ox, oy, c) => {
    g.fillStyle = c;
    for (let yy = 0; yy < 24; yy++) for (let xx = 0; xx < w; xx++) if (id[(yy * w + xx) * 4 + 3] > 120) g.fillRect(x + xx + ox, y + yy - 2 + oy, 1, 1);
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

// Classic red/blue framed text box (drawn at 2x the game's pixel size, so the text stays easy to read),
// with an optional framed portrait of whoever is talking sitting on top of it.
const DFONT = 'bold 15px Verdana, Tahoma, sans-serif';
export class Dialog {
  constructor() {
    [this.cv, this.g] = makeCanvas('dialog', 480, 96);
    // the portrait canvas is deliberately low-res: 80 px portraits (assets/portraits, made by tools_pixelate_portraits.py)
    // inside a 3 px frame, blown up with hard pixels so they read as pixel art, not photos
    [this.pcv, this.pg] = makeCanvas('portrait', 86, 86);
    [this.ccv, this.cg] = makeCanvas('choice', 260, 40);
    this.open = false; this.lines = []; this.page = 0; this.shown = 0; this.onBlip = null; this.portrait = null;
    this.choices = null; this.sel = 0;
  }
  // choices: [{ label, pick() }] - offered once the last page has been read; pick() may show() the next bit
  show(lines, portrait = null, choices = null) {
    // wrap every line to the box (text used to run off the right edge)
    const maxW = 480 - 48, wrap = (s) => {
      const out = []; let cur = '';
      for (const w of String(s).split(' ')) { const t = cur ? cur + ' ' + w : w; if (cur && measure(t, DFONT) > maxW) { out.push(cur); cur = w; } else cur = t; }
      out.push(cur); return out;
    };
    lines = lines.flatMap(wrap);
    this.lines = lines.length ? lines : ['...']; this.page = 0; this.shown = 0; this.open = true; this.cv.style.display = 'block';
    this.choices = choices && choices.length ? choices : null; this.sel = 0; this.ccv.style.display = 'none';
    this.portrait = portrait; this.pcv.style.display = portrait ? 'block' : 'none';
    if (portrait) { if (portrait.complete === false) portrait.onload = () => this.drawPortrait(); this.drawPortrait(); }
  }
  close() { this.open = false; this.cv.style.display = 'none'; this.pcv.style.display = 'none'; this.ccv.style.display = 'none'; }
  get lastPage() { return (this.page + 1) * 2 >= this.lines.length; }
  get choosing() { return !!this.choices && this.lastPage && this.shown >= this.pageText.join('').length; }
  move(d) { if (!this.choosing) return false; this.sel = (this.sel + d + this.choices.length) % this.choices.length; this.drawChoices(); return true; }
  drawChoices() {
    const c = this.choices, h = 16 + c.length * 26, w = Math.min(460, Math.max(200, 46 + Math.max(...c.map((o) => measure(o.label, DFONT)))));
    if (this.ccv.height !== h || this.ccv.width !== w) {   // as wide as the longest option, growing to the left
      this.ccv.width = w; this.ccv.height = h; this.cg.imageSmoothingEnabled = false;
      this.ccv.style.width = `calc(var(--px) * ${w / 2})`; this.ccv.style.height = `calc(var(--px) * ${h / 2})`;
    }
    const g = this.cg;
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#383838'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e05a3a'; g.fillRect(2, 2, w - 4, h - 4);
    g.fillStyle = '#f8f8f8'; g.fillRect(6, 6, w - 12, h - 12);
    c.forEach((o, i) => {
      const y = 10 + i * 26;
      if (i === this.sel) { g.fillStyle = '#383838'; for (let k = 0; k < 5; k++) g.fillRect(14 + k * 2, y + 4 + k, 2, 12 - k * 2); }
      pixelText(g, o.label, 30, y + 2, '#383838', '#d4d4cc', DFONT);
    });
    this.ccv.style.display = 'block';
  }
  drawPortrait() {
    const g = this.pg, p = this.portrait; if (!p) return;
    g.clearRect(0, 0, 86, 86);
    g.fillStyle = '#383838'; g.fillRect(0, 0, 86, 86);
    g.fillStyle = '#e05a3a'; g.fillRect(1, 1, 84, 84);
    g.fillStyle = '#f8f8f8'; g.fillRect(2, 2, 82, 82);
    g.fillStyle = '#6890c8'; g.fillRect(3, 3, 80, 80);
    g.imageSmoothingEnabled = false;   // portraits are 80 px (1:1); the 16 px pixel faces scale up 5x
    try { g.drawImage(p, 0, 0, p.width, p.height, 3, 3, 80, 80); } catch (_) { /* not loaded yet */ }
  }
  get pageText() { return [this.lines[this.page * 2] ?? '', this.lines[this.page * 2 + 1] ?? '']; }
  advance() {
    const total = this.pageText.join('').length;
    if (this.shown < total) { this.shown = total; return; }
    if ((this.page + 1) * 2 < this.lines.length) { this.page++; this.shown = 0; return; }
    const ch = this.choices?.[this.sel];
    this.close();
    ch?.pick?.();
  }
  update(dt, t) {
    if (!this.open) return;
    const before = Math.floor(this.shown);
    this.shown = Math.min(this.shown + dt * 45, this.pageText.join('').length);
    if (Math.floor(this.shown) !== before && Math.floor(this.shown) % 3 === 0 && this.onBlip) this.onBlip();
    if (this.choosing && this.ccv.style.display === 'none') this.drawChoices();
    const g = this.g, W = 480, H = 96;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#383838'; g.fillRect(2, 2, W - 4, H - 4);
    g.fillStyle = '#e05a3a'; g.fillRect(4, 4, W - 8, H - 8);   // red frame (LeafGreen-ish)
    g.fillStyle = '#f8f8f8'; g.fillRect(8, 8, W - 16, H - 16);
    g.fillStyle = '#6890c8'; g.fillRect(10, 10, W - 20, 2); g.fillRect(10, H - 12, W - 20, 2); g.fillRect(10, 10, 2, H - 20); g.fillRect(W - 12, 10, 2, H - 20);
    let left = Math.floor(this.shown);
    const [a, b] = this.pageText;
    pixelText(g, a.slice(0, left), 24, 20, '#383838', '#d4d4cc', DFONT); left -= a.length;
    if (left > 0) pixelText(g, b.slice(0, left), 24, 54, '#383838', '#d4d4cc', DFONT);
    if (this.shown >= (a + b).length && !this.choosing && Math.floor(t * 3) % 2 === 0) { // blinking arrow
      g.fillStyle = '#e05a3a'; for (let i = 0; i < 5; i++) g.fillRect(W - 36 + i * 2, 70 + i * 2, 14 - i * 4, 2);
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
