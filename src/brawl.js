// GRACHT BRAWL: a tiny platform fighter on the lounge TV. Dominic vs Owen (CPU), two stocks each.
// Hit someone to raise their damage %, and the higher it is, the further they fly. Knock them off the stage.
// Controls (from main.js): ix (-1..1), up/down held, jump / atk / confirm edges.
import { pixelText, measure } from './hud.js';

const W = 256, H = 144;
const STAGE = { x0: 44, x1: 212, y: 104 };
const PLATS = [{ x0: 66, x1: 108, y: 76 }, { x0: 148, x1: 190, y: 76 }];
const GRAV = 540, MOVE = 72, JUMP = 200;
const LOOK = {
  dom: { name: 'DOM', shirt: '#26262b', pants: '#151517', skin: '#e9b994', hair: '#1e1612', shoe: '#e8e6e0', trim: '#d8b24a' },
  owen: { name: 'OWEN', shirt: '#3b5f8a', pants: '#22252a', skin: '#ecb994', hair: '#5a3e2a', shoe: '#eeeeee', trim: '#9fc3ee' },
};
const ATK = {   // startup .. end of active frames, total length, damage, knockback base + growth, direction
  jab: { a0: 0.05, a1: 0.13, len: 0.22, dmg: [3, 5], base: 45, grow: 0.9, dir: [1, -0.45], box: [8, -12, 11, 8] },
  smash: { a0: 0.2, a1: 0.3, len: 0.48, dmg: [11, 14], base: 105, grow: 2.3, dir: [1, -0.6], box: [8, -13, 15, 10] },
  up: { a0: 0.07, a1: 0.17, len: 0.3, dmg: [7, 9], base: 90, grow: 1.7, dir: [0.15, -1], box: [-6, -26, 12, 11] },
};
const pick = (a) => a[Math.random() * a.length | 0];
const rnd = (a, b) => a + Math.random() * (b - a);

export function createBrawl({ canvas, onQuip, onSfx, onEnd }) {
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d'); g.imageSmoothingEnabled = false;
  const tmp = document.createElement('canvas'); tmp.width = 160; tmp.height = 24;
  const tg = tmp.getContext('2d');
  let P1, P2, phase = 'off', t = 0, sel = 0, quip = '', quipT = 0, shake = 0, winner = null, acc = 0;
  const sparks = [];
  const ai = { t: 0, ctl: { ix: 0, up: false, down: false, jump: false, atk: false } };

  const fighter = (k, x, face) => ({ k, x, y: STAGE.y, vx: 0, vy: 0, face, dmg: 0, stocks: 2, ground: true, jumps: 1, atk: 0, kind: null, hit: false, stun: 0, inv: 0, cool: 0, dead: 0, walk: 0, flash: 0 });
  function reset() { P1 = fighter('dom', 92, 1); P2 = fighter('owen', 164, -1); phase = 'count'; t = 0; sel = 0; winner = null; sparks.length = 0; }
  function say(line) { quip = line; quipT = 2.6; onQuip?.(line); }

  function step(f, o, c, dt) {
    if (f.dead > 0) { f.dead -= dt; if (f.dead <= 0) Object.assign(f, { x: 128, y: 10, vx: 0, vy: 0, dmg: 0, inv: 1.6, stun: 0, atk: 0 }); return; }
    f.inv -= dt; f.cool -= dt; f.flash -= dt;
    if (f.stun > 0) f.stun -= dt;
    else {
      const busy = f.atk > 0 && f.ground;
      const target = busy ? 0 : c.ix * MOVE, accel = f.ground ? 950 : 520;
      f.vx += Math.max(-accel * dt, Math.min(accel * dt, target - f.vx));
      if (Math.abs(c.ix) > 0.3 && f.atk <= 0) f.face = Math.sign(c.ix);
      if (c.jump && (f.ground || f.jumps > 0)) { if (!f.ground) f.jumps--; f.vy = -JUMP; f.ground = false; onSfx?.('jump'); }
      if (c.atk && f.atk <= 0 && f.cool <= 0) {
        f.kind = c.up ? 'up' : Math.abs(c.ix) > 0.6 && f.ground ? 'smash' : 'jab';
        f.atk = ATK[f.kind].len; f.hit = false; f.cool = ATK[f.kind].len + 0.05; onSfx?.(f.kind === 'smash' ? 'charge' : 'swing');
      }
    }
    if (f.stun > 0 && f.ground) f.vx *= 0.88;
    f.vy += GRAV * dt;
    const py = f.y;
    f.x += f.vx * dt; f.y += f.vy * dt;
    f.ground = false;
    for (const s of [STAGE, ...PLATS]) {
      if (s !== STAGE && c.down) continue;    // drop through the floating platforms
      if (f.vy >= 0 && py <= s.y + 0.5 && f.y >= s.y && f.x > s.x0 - 3 && f.x < s.x1 + 3) { f.y = s.y; f.vy = 0; f.ground = true; f.jumps = 1; }
    }
    // the stage is solid from the side
    if (f.y > STAGE.y + 1 && f.y < STAGE.y + 26 && f.x > STAGE.x0 - 4 && f.x < STAGE.x1 + 4) f.x = f.x < 128 ? STAGE.x0 - 4 : STAGE.x1 + 4;
    if (f.ground && Math.abs(f.vx) > 5) f.walk += dt * 10;
    // attacks
    if (f.atk > 0) {
      const A = ATK[f.kind], el = A.len - f.atk;
      if (!f.hit && el >= A.a0 && el <= A.a1 && o.dead <= 0 && o.inv <= 0) {
        const bx = f.face > 0 ? f.x + A.box[0] : f.x - A.box[0] - A.box[2], by = f.y + A.box[1];
        if (bx < o.x + 5 && bx + A.box[2] > o.x - 5 && by < o.y && by + A.box[3] > o.y - 17) {
          f.hit = true;
          const dmg = Math.round(rnd(A.dmg[0], A.dmg[1]));
          o.dmg = Math.min(999, o.dmg + dmg);
          const kb = A.base + o.dmg * A.grow, dx = A.dir[0] * f.face, dy = A.dir[1], n = Math.hypot(dx, dy);
          o.vx = dx / n * kb; o.vy = dy / n * kb; o.ground = false;
          o.stun = 0.12 + kb / 700; o.flash = 0.15; o.atk = 0;
          shake = Math.min(4, kb / 60);
          for (let i = 0; i < 6; i++) sparks.push({ x: o.x, y: o.y - 9, vx: rnd(-60, 60), vy: rnd(-70, 20), t: 0.3 });
          onSfx?.(kb > 150 ? 'bighit' : 'hit');
          if (o.k === 'owen' && f.kind === 'smash' && Math.random() < 0.45) say('As IF dude');
        }
      }
      f.atk -= dt;
    }
    // blast zones
    if (f.x < -26 || f.x > W + 26 || f.y > H + 34 || f.y < -80) {
      f.stocks--; f.dead = 1.1; shake = 5; onSfx?.('ko');
      for (let i = 0; i < 14; i++) sparks.push({ x: Math.max(4, Math.min(W - 4, f.x)), y: Math.max(4, Math.min(H - 4, f.y)), vx: rnd(-120, 120), vy: rnd(-120, 120), t: 0.5 });
      if (f.k === 'owen') say(f.stocks > 0 ? pick(['oh fuck this', 'As IF dude', 'This is actually my worst guy']) : 'oh fuck this');
      if (f.stocks <= 0) { phase = 'game'; t = 0; winner = o; onSfx?.('game'); }
    }
  }

  // Owen's brain: chase, poke, smash when you're high, and always try to get back to the stage
  function think(dt) {
    ai.t -= dt;
    const c = ai.ctl; c.jump = false; c.atk = false;
    if (ai.t > 0) return c;
    ai.t = rnd(0.09, 0.22);
    const me = P2, you = P1, dx = you.x - me.x, dy = you.y - me.y;
    const off = me.x < STAGE.x0 + 2 || me.x > STAGE.x1 - 2;
    c.up = false; c.down = false;
    if (off && !me.ground) {                       // recover
      c.ix = me.x < 128 ? 1 : -1;
      if (me.vy > 20 && (me.jumps > 0) && me.y > STAGE.y - 30) c.jump = true;
      else if (me.jumps === 0 && me.y > STAGE.y + 4 && me.cool <= 0 && Math.abs(me.x - 128) < 110) { c.up = true; c.atk = true; me.vy = -170; }   // up-B-ish recovery
      return c;
    }
    if (you.dead > 0) { c.ix = Math.abs(me.x - 128) > 20 ? Math.sign(128 - me.x) : 0; return c; }
    const chase = Math.abs(dx) > 13;
    const youOff = you.x < STAGE.x0 || you.x > STAGE.x1;
    c.ix = chase && !(youOff && Math.abs(me.x - (dx > 0 ? STAGE.x1 : STAGE.x0)) < 14) ? Math.sign(dx) : 0;
    if (Math.random() < 0.12) c.ix = 0;           // a little hesitation keeps it beatable
    if (dy < -22 && me.ground && Math.random() < 0.35) c.jump = true;
    if (dy > 10 && !me.ground && Math.random() < 0.3) c.down = true;
    if (Math.abs(dx) < 19 && Math.abs(dy) < 14 && Math.random() < 0.5) {
      c.atk = true;
      if (you.dmg > 55 && Math.random() < 0.55) c.ix = Math.sign(dx);
      else c.ix = 0;
    } else if (Math.abs(dx) < 12 && dy < -10 && dy > -34 && Math.random() < 0.5) { c.up = true; c.atk = true; }
    return c;
  }

  // ------------------------------------------------------------ drawing
  function big(text, cx, cy, scale, color, shadow = '#000') {
    tg.clearRect(0, 0, tmp.width, tmp.height);
    const w = pixelText(tg, text, 0, 2, color, shadow);
    g.drawImage(tmp, 0, 0, w + 2, 20, Math.round(cx - (w + 2) * scale / 2), Math.round(cy - 10 * scale), (w + 2) * scale, 20 * scale);
  }
  function drawFighter(f) {
    if (f.dead > 0) return;
    if (f.inv > 0 && Math.floor(f.inv * 12) % 2) return;
    const L = LOOK[f.k], x = Math.round(f.x), y = Math.round(f.y), s = f.face;
    const R = (c, rx, ry, w, h) => { g.fillStyle = f.flash > 0 ? '#ffffff' : c; g.fillRect(s > 0 ? x + rx : x - rx - w, y + ry, w, h); };
    const st = f.ground && Math.abs(f.vx) > 5 ? Math.round(Math.sin(f.walk) * 1.5) : 0;
    R(L.pants, -3, -6, 3, 5 + st); R(L.pants, 1, -6, 3, 5 - st);        // legs
    R(L.shoe, -3, -1 + st, 3, 1); R(L.shoe, 1, -1 - st, 3, 1);
    R(L.shirt, -4, -12, 8, 7);                                           // body
    R(L.skin, -4, -19, 8, 7); R(L.hair, -4, -20, 8, 2); R(L.hair, -5, -19, 2, 3);   // head
    R('#1b1b1b', 2, -16, 1, 2);                                          // eye
    if (f.k === 'dom') R(L.trim, 3, -7, 1, 2);                           // the keychain
    else R(L.trim, -4, -9, 8, 1);
    if (f.atk > 0) {                                                     // the punch
      const A = ATK[f.kind], el = A.len - f.atk, active = el >= A.a0 && el <= A.a1;
      if (f.kind === 'up') R(L.skin, -1, active ? -26 : -22, 3, active ? 7 : 4);
      else R(L.skin, 4, -10, active ? (f.kind === 'smash' ? 9 : 6) : 2, 3);
      if (active && f.kind === 'smash') R('#fff6a0', 13, -11, 3, 5);
    } else { R(L.shirt, 4, -11, 2, 4); }
  }
  function draw() {
    const sx = shake > 0 ? Math.round(rnd(-shake, shake)) : 0, sy = shake > 0 ? Math.round(rnd(-shake, shake)) : 0;
    g.save(); g.translate(sx, sy);
    // dusk sky over the canal
    const sky = ['#2a2350', '#3d2c62', '#5a3570', '#7d3f72', '#a54e6c', '#d0675e', '#ee8f5a'];
    sky.forEach((c, i) => { g.fillStyle = c; g.fillRect(-8, i * 11 - 8, W + 16, 12); });
    // canal houses (gables, lit windows)
    let hx = -10; let hi = 0;
    while (hx < W + 10) {
      const w = 18 + ((hi * 7) % 9), h = 34 + ((hi * 13) % 18), top = 104 - h;
      g.fillStyle = ['#2b2340', '#33294a', '#281f3a'][hi % 3]; g.fillRect(hx, top, w, h + 4);
      g.fillRect(hx + 3, top - 5, w - 6, 5); g.fillRect(hx + 6, top - 8, w - 12, 3);
      g.fillStyle = '#f2c66a';
      for (let wy = top + 4; wy < 96; wy += 9) for (let wx = hx + 3; wx < hx + w - 4; wx += 6) if ((wx * 7 + wy * 3 + hi) % 5 < 2) g.fillRect(wx, wy, 3, 4);
      hx += w + 1; hi++;
    }
    // the water
    g.fillStyle = '#1d2a48'; g.fillRect(-8, 108, W + 16, 44);
    g.fillStyle = '#3a5a86'; for (let i = 0; i < 30; i++) g.fillRect(((i * 37 + Math.floor(t * 12)) % (W + 20)) - 10, 114 + (i * 11) % 28, 6, 1);
    // the stage: a bluestone quay block, plus two bike-rack planks
    g.fillStyle = '#5e6670'; g.fillRect(STAGE.x0, STAGE.y, STAGE.x1 - STAGE.x0, 5);
    g.fillStyle = '#8b939c'; g.fillRect(STAGE.x0, STAGE.y, STAGE.x1 - STAGE.x0, 1);
    g.fillStyle = '#6b3a2a'; g.fillRect(STAGE.x0 + 4, STAGE.y + 5, STAGE.x1 - STAGE.x0 - 8, 14);
    g.fillStyle = '#7d4632'; for (let by = 0; by < 3; by++) for (let bx = STAGE.x0 + 4 + (by % 2) * 4; bx < STAGE.x1 - 8; bx += 8) g.fillRect(bx, STAGE.y + 6 + by * 5, 7, 4);
    g.fillStyle = '#4a2a1e'; g.fillRect(STAGE.x0 + 12, STAGE.y + 19, STAGE.x1 - STAGE.x0 - 24, 6);
    for (const p of PLATS) { g.fillStyle = '#a7774a'; g.fillRect(p.x0, p.y, p.x1 - p.x0, 3); g.fillStyle = '#6b4a2c'; g.fillRect(p.x0, p.y + 3, p.x1 - p.x0, 1); }
    drawFighter(P2); drawFighter(P1);
    for (const s of sparks) { g.fillStyle = s.t > 0.15 ? '#fff6a0' : '#ff9a3a'; g.fillRect(Math.round(s.x), Math.round(s.y), 2, 2); }
    g.restore();
    // HUD: damage + stocks
    const card = (f, x) => {
      const L = LOOK[f.k];
      g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(x, 124, 58, 18);
      pixelText(g, L.name, x + 3, 125, '#f8f8f8', '#000', 'bold 8px Verdana, sans-serif');
      const pct = f.dmg + '%', col = f.dmg < 50 ? '#f8f8f8' : f.dmg < 100 ? '#f8d070' : '#ff6a4a';
      pixelText(g, pct, x + 56 - measure(pct, 'bold 10px Verdana, sans-serif'), 129, col, '#000', 'bold 10px Verdana, sans-serif');
      for (let i = 0; i < f.stocks; i++) { g.fillStyle = L.shirt; g.fillRect(x + 3 + i * 6, 136, 4, 4); g.fillStyle = L.skin; g.fillRect(x + 3 + i * 6, 135, 4, 2); }
    };
    card(P1, 62); card(P2, 136);
    if (quipT > 0 && quip) {
      const txt = 'OWEN: ' + quip, w = measure(txt, 'bold 8px Verdana, sans-serif') + 8;
      g.fillStyle = '#383838'; g.fillRect(Math.round(128 - w / 2) - 1, 3, w + 2, 14);
      g.fillStyle = '#f8f8f8'; g.fillRect(Math.round(128 - w / 2), 4, w, 12);
      pixelText(g, txt, Math.round(128 - w / 2) + 4, 5, '#303030', null, 'bold 8px Verdana, sans-serif');
    }
    if (phase === 'count') big(t < 0.6 ? '3' : t < 1.2 ? '2' : t < 1.8 ? '1' : 'GO!', 128, 58, 3, '#f8d878');
    if (phase === 'game') big('GAME!', 128, 58, 3, '#f8f8f8');
    if (phase === 'menu') {
      g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(0, 0, W, H);
      big(winner === P1 ? 'DOM WINS!' : 'OWEN WINS!', 128, 40, 2, winner === P1 ? '#f8d878' : '#9fc3ee');
      big('1 MORE?', 128, 72, 2, '#f8f8f8');
      ['YES', 'NO'].forEach((s, i) => {
        const x = i ? 152 : 104;
        if (sel === i) { g.fillStyle = '#e05a3a'; g.fillRect(x - 18, 90, 36, 16); }
        big(s, x, 99, 1, '#f8f8f8');
      });
    }
  }

  return {
    get isOpen() { return phase !== 'off'; },
    get dbg() { return { phase, t, P1, P2 }; },
    open() { canvas.style.display = 'block'; reset(); say(pick(['I dont remember this one', 'This is actually my worst guy'])); },
    close() { canvas.style.display = 'none'; phase = 'off'; },
    update(dt, c) {
      if (phase === 'off') return;
      t += dt; quipT -= dt; shake = Math.max(0, shake - dt * 20);
      for (const s of sparks) { s.t -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 200 * dt; }
      for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].t <= 0) sparks.splice(i, 1);
      const none = { ix: 0, up: false, down: false, jump: false, atk: false };
      if (phase === 'count') { if (t > 2.2) { phase = 'fight'; t = 0; } }
      else if (phase === 'fight' || phase === 'game') {
        acc += dt;
        const fixed = 1 / 120;
        const fight = phase === 'fight';
        const c1 = fight ? c : none, c2 = fight ? think(dt) : none;
        let first = true;
        while (acc >= fixed) {
          step(P1, P2, first ? c1 : { ...c1, jump: false, atk: false }, fixed);
          step(P2, P1, first ? c2 : { ...c2, jump: false, atk: false }, fixed);
          acc -= fixed; first = false;
        }
        if (phase === 'game' && t > 1.6) { phase = 'menu'; t = 0; sel = 0; say(winner === P2 ? pick(['Too easy.', 'Was that it?', 'Cute.']) : pick(['oh fuck this', 'As IF dude'])); }
      } else if (phase === 'menu') {
        if (c.ix < -0.5) sel = 0; if (c.ix > 0.5) sel = 1;
        if ((c.confirm) && t > 0.4) {
          onSfx?.('select');
          if (sel === 0) { reset(); say('Okay okay. One more.'); } else onEnd?.(winner === P1 ? 'dom' : 'owen');
        }
      }
      draw();
    },
  };
}
