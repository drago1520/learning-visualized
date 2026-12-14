/*
 * 1960s panel instruments drawn on canvas: Honeywell-style strip-chart recorders, square-case
 * D'Arsonval meters, synchro position dials, annunciator windows, nameplates and the graphic
 * (mimic) loop. These canvases become textures on the panels in room.js.
 */

export const PANEL_FACE = '#b7bbb4';   // light grey-green enamel, as in the ORNL photos
export const PANEL_EDGE = '#8f948c';
export const CASE_BLACK = '#17181a';
export const DIAL_CREAM = '#efe8d2';
export const INK = '#1a1a1a';
export const RED = '#c8372d';
export const AMBER = '#f0a63a';
export const GREEN = '#3fae6a';
const MONO = '500 {s}px ui-monospace, Menlo, Consolas, monospace';
const SANS = '{w} {s}px -apple-system, "Helvetica Neue", Arial, sans-serif';
export const font = (s, w = 500, mono = false) => (mono ? MONO : SANS).replace('{s}', s).replace('{w}', w);

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export function nameplate(ctx, x, y, w, h, text, sub) {
  ctx.fillStyle = '#0d0e10'; roundRect(ctx, x, y, w, h, 3); ctx.fill();
  ctx.strokeStyle = '#3a3c40'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#f3efe4'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = font(Math.min(h * 0.5, w / (text.length * 0.62)), 600);
  ctx.fillText(text, x + w / 2, y + h / (sub ? 2.8 : 2));
  if (sub) { ctx.font = font(h * 0.3, 500); ctx.fillStyle = '#b8b3a4'; ctx.fillText(sub, x + w / 2, y + h * 0.75); }
}

export function screw(ctx, x, y, r = 4) {
  ctx.fillStyle = '#6f736d'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2e302c'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x - r * 0.7, y - r * 0.4); ctx.lineTo(x + r * 0.7, y + r * 0.4); ctx.stroke();
}

/** Square-case meter with a 90° arc scale (like the three meters in the Weinberg photo). */
export function meter(ctx, x, y, w, h, o) {
  const { label = '', min = 0, max = 100, value = 0, unit = '', fmt, ticks = 5, redFrom = null, log = false, minor = 2 } = o;
  ctx.fillStyle = CASE_BLACK; roundRect(ctx, x, y, w, h, 6); ctx.fill();
  const pad = w * 0.07;
  ctx.fillStyle = DIAL_CREAM; roundRect(ctx, x + pad, y + pad, w - 2 * pad, h - 2 * pad, 4); ctx.fill();
  // scale arc
  const cx = x + w / 2, cy = y + h * 0.92, R = Math.min(w, h) * 0.78;
  const a0 = -Math.PI / 2 - Math.PI / 4.4, a1 = -Math.PI / 2 + Math.PI / 4.4;
  const toA = v => {
    let f = log ? (Math.log10(Math.max(v, min)) - Math.log10(min)) / (Math.log10(max) - Math.log10(min)) : (v - min) / (max - min);
    f = Math.min(1, Math.max(0, f)); return a0 + (a1 - a0) * f;
  };
  ctx.save(); ctx.beginPath(); roundRect(ctx, x + pad, y + pad, w - 2 * pad, h - 2 * pad, 4); ctx.clip();
  if (redFrom !== null) {
    ctx.strokeStyle = RED; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(cx, cy, R, toA(redFrom), a1); ctx.stroke();
  }
  ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, R, a0, a1); ctx.stroke();
  ctx.fillStyle = INK; ctx.font = font(Math.max(8, w * 0.085), 500); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const n = ticks * minor;
  for (let i = 0; i <= n; i++) {
    const major = i % minor === 0;
    const v = log ? min * Math.pow(max / min, i / n) : min + (max - min) * i / n;
    const a = toA(v);
    const r1 = R, r2 = R - (major ? w * 0.07 : w * 0.035);
    ctx.lineWidth = major ? 1.6 : 1; ctx.beginPath();
    ctx.moveTo(cx + r1 * Math.cos(a), cy + r1 * Math.sin(a)); ctx.lineTo(cx + r2 * Math.cos(a), cy + r2 * Math.sin(a)); ctx.stroke();
    if (major) {
      const tx = cx + (R - w * 0.16) * Math.cos(a), ty = cy + (R - w * 0.16) * Math.sin(a);
      ctx.fillText(fmt ? fmt(v) : (log ? fmtLog(v) : fmtNum(v)), tx, ty);
    }
  }
  // needle
  const a = toA(value);
  ctx.strokeStyle = '#111'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + (R + 2) * Math.cos(a), cy + (R + 2) * Math.sin(a)); ctx.stroke();
  ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(cx, cy, w * 0.05, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // label
  ctx.fillStyle = INK; ctx.font = font(Math.max(8, w * 0.085), 600); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(label, cx, y + pad + h * 0.17);
  if (unit) { ctx.font = font(Math.max(7, w * 0.07), 500); ctx.fillText(unit, cx, y + pad + h * 0.27); }
  screw(ctx, x + 7, y + 7, 3); screw(ctx, x + w - 7, y + 7, 3); screw(ctx, x + 7, y + h - 7, 3); screw(ctx, x + w - 7, y + h - 7, 3);
}
function fmtNum(v) { return Math.abs(v) >= 1000 ? (v / 1000).toFixed(v % 1000 ? 1 : 0) + 'k' : Number.isInteger(v) ? String(v) : v.toFixed(1); }
function fmtLog(v) { const e = Math.round(Math.log10(v)); return e >= 0 && e < 4 ? String(Math.pow(10, e)) : `10${sup(e)}`; }
const sup = e => String(e).replace('-', '⁻').replace(/\d/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);

/** Digital-looking 1960s mechanical counter (Veeder-Root style). */
export function counter(ctx, x, y, w, h, text, label) {
  ctx.fillStyle = CASE_BLACK; roundRect(ctx, x, y, w, h, 4); ctx.fill();
  const digits = String(text);
  const dw = (w - 10) / digits.length;
  for (let i = 0; i < digits.length; i++) {
    ctx.fillStyle = '#f5f1e6'; ctx.fillRect(x + 5 + i * dw + 1, y + h * 0.28, dw - 2, h * 0.5);
    ctx.fillStyle = INK; ctx.font = font(h * 0.38, 600, true); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(digits[i], x + 5 + i * dw + dw / 2, y + h * 0.53);
  }
  if (label) { ctx.fillStyle = '#ddd'; ctx.font = font(h * 0.17, 600); ctx.textAlign = 'center'; ctx.fillText(label, x + w / 2, y + h * 0.14); }
}

/** Synchro rod-position dial: pointer over 0–60 in. scale + inch counter. */
export function rodDial(ctx, x, y, w, h, inchesWithdrawn, label, limits) {
  ctx.fillStyle = CASE_BLACK; roundRect(ctx, x, y, w, h, 6); ctx.fill();
  const cx = x + w / 2, cy = y + h * 0.47, R = w * 0.36;
  ctx.fillStyle = DIAL_CREAM; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 1.2;
  ctx.font = font(w * 0.075, 500); ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = 0; i <= 60; i += 2) {
    const a = -Math.PI * 0.75 + (Math.PI * 1.5) * i / 60;
    const maj = i % 10 === 0;
    ctx.beginPath(); ctx.moveTo(cx + R * Math.cos(a), cy + R * Math.sin(a)); ctx.lineTo(cx + (R - (maj ? 8 : 4)) * Math.cos(a), cy + (R - (maj ? 8 : 4)) * Math.sin(a)); ctx.stroke();
    if (maj) ctx.fillText(String(i), cx + (R - 17) * Math.cos(a), cy + (R - 17) * Math.sin(a));
  }
  const a = -Math.PI * 0.75 + (Math.PI * 1.5) * Math.min(60, Math.max(0, inchesWithdrawn)) / 60;
  ctx.strokeStyle = RED; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + (R - 4) * Math.cos(a), cy + (R - 4) * Math.sin(a)); ctx.stroke();
  ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = INK; ctx.font = font(w * 0.08, 600); ctx.fillText('INCHES WITHDRAWN', cx, cy + R * 0.55);
  // label and limit lamps
  ctx.fillStyle = '#eee'; ctx.font = font(w * 0.11, 700); ctx.fillText(label, cx, y + h * 0.9);
  lamp(ctx, x + w * 0.2, y + h * 0.9, 6, limits.lower, RED); lamp(ctx, x + w * 0.8, y + h * 0.9, 6, limits.upper, GREEN);
}

export function lamp(ctx, x, y, r, on, color) {
  ctx.fillStyle = on ? color : '#2a2a2a'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  if (on) { ctx.shadowColor = color; ctx.shadowBlur = r * 2; ctx.fill(); ctx.shadowBlur = 0; }
  ctx.strokeStyle = '#777'; ctx.lineWidth = 1; ctx.stroke();
}

/** Annunciator window row(s): dark tiles, lit ones glow amber/red, flashing when new. */
export function annunciator(ctx, x, y, w, h, tiles, cols, blink = true) {
  const rows = Math.ceil(tiles.length / cols), tw = w / cols, th = h / rows;
  ctx.fillStyle = '#0b0c0d'; ctx.fillRect(x, y, w, h);
  tiles.forEach((t, i) => {
    const tx = x + (i % cols) * tw, ty = y + Math.floor(i / cols) * th;
    const lit = t.on && (!t.ack && blink ? Math.floor(performance.now() / 350) % 2 === 0 : true);
    ctx.fillStyle = lit ? (t.color || AMBER) : '#1c1d1f';
    ctx.fillRect(tx + 2, ty + 2, tw - 4, th - 4);
    ctx.fillStyle = lit ? '#1a1200' : '#4a4b4d';
    ctx.font = font(Math.min(th * 0.3, tw / 9), 700); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const lines = t.text.split('\n');
    lines.forEach((l, k) => ctx.fillText(l, tx + tw / 2, ty + th / 2 + (k - (lines.length - 1) / 2) * th * 0.32));
  });
}

/** Scrolling strip-chart recorder. Pens read values via `get(readings)`; paper scrolls downwards. */
export class StripChart {
  constructor(o) {
    this.o = Object.assign({ label: '', min: 0, max: 100, pens: [], log: false, samplesPerSec: 2, length: 240, grid: 10 }, o);
    this.buf = this.o.pens.map(() => new Float32Array(this.o.length).fill(NaN));
    this.head = 0; this.acc = 0; this.rangeFlag = null;
  }
  push(readings, dt) {
    this.acc += dt;
    const per = 1 / this.o.samplesPerSec;
    while (this.acc >= per) {
      this.acc -= per;
      this.o.pens.forEach((p, i) => { this.buf[i][this.head] = p.get(readings); });
      this.head = (this.head + 1) % this.o.length;
    }
  }
  reset() { this.buf.forEach(b => b.fill(NaN)); this.head = 0; }
  /** Draw a Honeywell-style recorder case with a paper window at (x,y,w,h). */
  draw(ctx, x, y, w, h, title, extraTop = null) {
    const o = this.o;
    ctx.fillStyle = '#2b2d2b'; roundRect(ctx, x, y, w, h, 8); ctx.fill();         // bakelite case
    ctx.strokeStyle = '#4a4d4a'; ctx.lineWidth = 2; ctx.stroke();
    const px = x + w * 0.1, py = y + h * 0.2, pw = w * 0.8, ph = h * 0.66;
    // paper
    ctx.fillStyle = '#f4efdc'; ctx.fillRect(px, py, pw, ph);
    ctx.save(); ctx.beginPath(); ctx.rect(px, py, pw, ph); ctx.clip();
    ctx.strokeStyle = 'rgba(70,120,80,.45)'; ctx.lineWidth = 1;
    const gy = ph / o.length * (o.samplesPerSec * 10); // one line per 10 s
    const off = (this.acc * o.samplesPerSec) * ph / o.length;
    for (let yy = py - gy + (ph - off) % gy; yy < py + ph + gy; yy += gy) { ctx.beginPath(); ctx.moveTo(px, yy); ctx.lineTo(px + pw, yy); ctx.stroke(); }
    for (let i = 0; i <= o.grid; i++) { const xx = px + pw * i / o.grid; ctx.beginPath(); ctx.moveTo(xx, py); ctx.lineTo(xx, py + ph); ctx.stroke(); }
    // traces: newest at the top (pen), older moving down
    const toX = v => {
      let f = o.log ? (Math.log10(Math.max(v, o.min)) - Math.log10(o.min)) / (Math.log10(o.max) - Math.log10(o.min)) : (v - o.min) / (o.max - o.min);
      return px + pw * Math.min(1, Math.max(0, f));
    };
    o.pens.forEach((p, i) => {
      ctx.strokeStyle = p.color; ctx.lineWidth = 1.6; ctx.beginPath(); let started = false;
      for (let k = 0; k < o.length; k++) {
        const idx = (this.head - 1 - k + o.length * 2) % o.length;
        const v = this.buf[i][idx]; if (Number.isNaN(v)) { started = false; continue; }
        const yy = py + (k * ph / o.length) + off;
        if (!started) { ctx.moveTo(toX(v), yy); started = true; } else ctx.lineTo(toX(v), yy);
      }
      ctx.stroke();
    });
    ctx.restore();
    // pen carriage bar and scale
    ctx.fillStyle = '#9a9ea0'; ctx.fillRect(px, py - 10, pw, 10);
    ctx.fillStyle = INK; ctx.font = font(Math.max(7, w * 0.045), 500); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    for (let i = 0; i <= o.grid; i += 2) {
      const v = o.log ? o.min * Math.pow(o.max / o.min, i / o.grid) : o.min + (o.max - o.min) * i / o.grid;
      ctx.fillText(o.log ? fmtLog(v) : fmtNum(v), px + pw * i / o.grid, py - 13);
    }
    o.pens.forEach((p, i) => {
      const v = this.buf[i][(this.head - 1 + o.length) % o.length];
      if (!Number.isNaN(v)) { ctx.fillStyle = p.color; ctx.beginPath(); ctx.moveTo(toX(v), py + 1); ctx.lineTo(toX(v) - 5, py - 8); ctx.lineTo(toX(v) + 5, py - 8); ctx.fill(); }
    });
    // brand plate and title
    ctx.fillStyle = '#d9d2bd'; roundRect(ctx, x + w / 2 - w * 0.17, y + 6, w * 0.34, h * 0.05, 3); ctx.fill();
    ctx.fillStyle = '#333'; ctx.font = font(h * 0.03, 700); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('Honeywell', x + w / 2, y + 6 + h * 0.025);
    if (extraTop) { ctx.fillStyle = '#eee'; ctx.font = font(h * 0.028, 600); ctx.fillText(extraTop, x + w / 2, y + h * 0.13); }
    nameplate(ctx, x + w * 0.2, y + h * 0.9, w * 0.6, h * 0.07, title);
  }
}

/** The graphic (mimic) board: loop lines coloured by temperature, with component symbols. */
export function tempColor(F) {
  const t = Math.min(1, Math.max(0, (F - 800) / 500));           // 800°F dark red -> 1300°F bright orange-yellow
  const r = Math.round(120 + 135 * t), g = Math.round(20 + 150 * t), b = Math.round(20 + 20 * (1 - t));
  return `rgb(${r},${g},${b})`;
}

export function pipe(ctx, pts, color, width = 10, flow = 0, phase = 0) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = '#0a0a0a'; ctx.lineWidth = width + 4; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  if (flow > 0.05) {
    ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = width * 0.3; ctx.setLineDash([width * 0.8, width * 2.2]); ctx.lineDashOffset = -phase * flow * 60;
    ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); ctx.restore();
  }
}

export function vessel(ctx, x, y, w, h, label, color) {
  ctx.fillStyle = color; ctx.strokeStyle = '#0a0a0a'; ctx.lineWidth = 3;
  roundRect(ctx, x, y, w, h, Math.min(w, h) * 0.3); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#111'; ctx.font = font(Math.min(w * 0.17, 13), 700); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  label.split('\n').forEach((l, i, a) => ctx.fillText(l, x + w / 2, y + h / 2 + (i - (a.length - 1) / 2) * 14));
}

export function readout(ctx, x, y, w, h, label, value, unit = '') {
  ctx.fillStyle = CASE_BLACK; roundRect(ctx, x, y, w, h, 3); ctx.fill();
  ctx.fillStyle = '#9fd39b'; ctx.font = font(h * 0.5, 600, true); ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  ctx.fillText(value, x + w - 6, y + h * 0.55);
  ctx.fillStyle = '#c9c4b4'; ctx.font = font(h * 0.26, 600); ctx.textAlign = 'left';
  ctx.fillText(label, x + 6, y + h * 0.3);
  if (unit) { ctx.font = font(h * 0.24, 500); ctx.fillText(unit, x + 6, y + h * 0.72); }
}

export function toggle(ctx, x, y, w, h, label, on, onText = 'ON', offText = 'OFF') {
  ctx.fillStyle = '#2b2d2b'; roundRect(ctx, x, y, w, h, 4); ctx.fill();
  ctx.fillStyle = on ? GREEN : '#555'; roundRect(ctx, x + w * 0.3, y + (on ? h * 0.12 : h * 0.5), w * 0.4, h * 0.38, 4); ctx.fill();
  ctx.fillStyle = '#eee'; ctx.font = font(Math.min(10, w * 0.22), 600); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(on ? onText : offText, x + w / 2, y + (on ? h * 0.31 : h * 0.69));
  ctx.fillStyle = '#ddd'; ctx.font = font(Math.min(9, w * 0.2), 600); ctx.fillText(label, x + w / 2, y - 7);
}

export function panelBackground(ctx, w, h) {
  ctx.fillStyle = PANEL_FACE; ctx.fillRect(0, 0, w, h);
  // subtle enamel shading and panel edge
  const g = ctx.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(0,0,0,.08)'); g.addColorStop(0.5, 'rgba(255,255,255,.04)'); g.addColorStop(1, 'rgba(0,0,0,.08)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 6; ctx.strokeRect(3, 3, w - 6, h - 6);
  for (const [sx, sy] of [[14, 14], [w - 14, 14], [14, h - 14], [w - 14, h - 14], [14, h / 2], [w - 14, h / 2]]) screw(ctx, sx, sy, 4);
}
