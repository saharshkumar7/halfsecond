import { velocity, type Analysis, type NearMiss } from '../core/nearmiss';
import type { PixelPoint, PixelTrack } from '../core/tracker';
import { FOOTPRINT, isVehicle, type Track } from '../core/types';

export const INK = '#15181b', YELLOW = '#f7b900', RED = '#d42a1e', ROAD = '#3a3f45', PAPER = '#f2f4f3';

const nearest = (tr: PixelTrack | undefined, t: number, tol = 0.5): PixelPoint | null => {
  let best: PixelPoint | null = null;
  for (const p of tr?.points ?? []) if (Math.abs(p.t - t) < tol && (!best || Math.abs(p.t - t) < Math.abs(best.t - t))) best = p;
  return best;
};

/** Where a road user's box is at time t, between two checked pictures. */
export function boxAt(tr: PixelTrack, t: number): PixelPoint {
  const p = tr.points;
  let i = p.length - 1;
  while (i > 0 && p[i - 1].t >= t) i--;
  const b = p[i], a = p[i - 1];
  if (!a || b.t <= t) return b;
  const k = (t - a.t) / (b.t - a.t), m = (x: number, y: number) => x + (y - x) * k;
  return { t, x: m(a.x, b.x), y: m(a.y, b.y), w: m(a.w, b.w), h: m(a.h, b.h) };
}

/** Live outlines over the picture. */
export function drawOverlay(c: HTMLCanvasElement, tracks: PixelTrack[], w: number, h: number, hot: Set<number>, t: number) {
  if (c.width !== w) c.width = w;
  if (c.height !== h) c.height = h;
  const g = c.getContext('2d')!, k = Math.max(w, h) / 960;
  g.clearRect(0, 0, w, h);
  for (const tr of tracks) {
    const p = boxAt(tr, t), danger = hot.has(tr.id);
    g.lineWidth = (danger ? 5 : 2.5) * k;
    g.strokeStyle = danger ? RED : isVehicle(tr.kind) ? YELLOW : '#fff';
    g.strokeRect(p.x - p.w / 2, p.y - p.h, p.w, p.h);
  }
}

/** Crops a still around the near-miss and hides faces, including riders'. */
export function eventPicture(still: HTMLCanvasElement, n: NearMiss, px: PixelTrack[], srcW: number, blur: boolean): HTMLCanvasElement {
  const k = still.width / srcW, g = still.getContext('2d')!, W = still.width, H = still.height;
  if (blur) {
    const small = document.createElement('canvas');
    small.width = Math.max(1, W >> 4); small.height = Math.max(1, H >> 4);
    small.getContext('2d')!.drawImage(still, 0, 0, small.width, small.height);
    g.imageSmoothingEnabled = false;
    for (const tr of px) {
      const p = nearest(tr, n.t, 0.6);
      if (!p || isVehicle(tr.kind) && tr.kind !== 'motorcycle') continue;
      const walker = tr.kind === 'person';
      const x = (p.x - p.w * 0.6) * k, w = p.w * 1.2 * k;
      const y = (p.y - p.h * (walker ? 1.06 : 1.75)) * k, h = p.h * (walker ? 0.34 : 0.95) * k;
      g.drawImage(small, (x / W) * small.width, (y / H) * small.height, (w / W) * small.width, (h / H) * small.height, x, y, w, h);
    }
    g.imageSmoothingEnabled = true;
  }
  const boxes: PixelPoint[] = [];
  g.lineWidth = Math.max(2, W / 300);
  for (const id of [n.vehicleId, ...n.personIds]) {
    const tr = px.find(t => t.id === id), p = nearest(tr, n.t, 1.2);
    if (!tr || !p) continue;
    boxes.push(p);
    g.strokeStyle = isVehicle(tr.kind) ? YELLOW : '#fff';
    g.strokeRect((p.x - p.w / 2) * k, (p.y - p.h) * k, p.w * k, p.h * k);
  }
  if (!boxes.length) return still;
  const x1 = Math.min(...boxes.map(b => b.x - b.w / 2)) * k, x2 = Math.max(...boxes.map(b => b.x + b.w / 2)) * k;
  const y1 = Math.min(...boxes.map(b => b.y - b.h)) * k, y2 = Math.max(...boxes.map(b => b.y)) * k;
  const cw = Math.min(Math.max((x2 - x1) * 1.35, (y2 - y1) * 2.16, W * 0.4), W, H * 1.6), ch = cw / 1.6;
  const cx = Math.max(0, Math.min(W - cw, (x1 + x2 - cw) / 2)), cy = Math.max(0, Math.min(H - ch, (y1 + y2 - ch) / 2));
  const out = document.createElement('canvas');
  out.width = Math.round(Math.max(cw, 480)); out.height = Math.round(out.width / 1.6);
  out.getContext('2d')!.drawImage(still, cx, cy, cw, ch, 0, 0, out.width, out.height);
  return out;
}

const posAt = (tr: Track, t: number) => {
  const p = tr.points;
  if (t < p[0].t - 0.05 || t > p[p.length - 1].t + 0.05) return null;
  const i = Math.max(0, Math.min(p.length - 1, Math.round((t - p[0].t) / 0.1)));
  return { i, ...p[i] };
};

/** The road seen from above. Vehicles' own paths paint the road, so no map is needed. */
export class RoadView {
  private raf = 0;
  private k: number;
  private x0: number;
  private y0: number;

  constructor(private c: HTMLCanvasElement, private a: Analysis, private label: (n: NearMiss) => string) {
    const pts = a.nearMisses.length ? a.nearMisses.map(n => n.at) : a.tracks.flatMap(t => t.points.filter((_, i) => i % 10 === 0));
    const q = (f: (p: { x: number; y: number }) => number, p: number) => { const s = pts.map(f).sort((m, n) => m - n); return s[Math.floor((s.length - 1) * p)] ?? 0; };
    const pad = 4.5, W = (c.width = 960), H = (c.height = 600);
    const x1 = q(p => p.x, 0.02) - pad, x2 = q(p => p.x, 0.98) + pad, y1 = q(p => p.y, 0.02) - pad, y2 = q(p => p.y, 0.98) + pad;
    this.k = Math.min(W / (x2 - x1), H / (y2 - y1), 70);
    this.x0 = (x1 + x2) / 2 - W / 2 / this.k;
    this.y0 = (y1 + y2) / 2 - H / 2 / this.k;
  }
  private X(x: number) { return (x - this.x0) * this.k; }
  private Y(y: number) { return this.c.height - (y - this.y0) * this.k; }

  private path(g: CanvasRenderingContext2D, tr: Track, from = -Infinity, to = Infinity) {
    g.beginPath();
    let on = false;
    for (const p of tr.points) {
      if (p.t < from || p.t > to) continue;
      if (on) g.lineTo(this.X(p.x), this.Y(p.y)); else g.moveTo(this.X(p.x), this.Y(p.y));
      on = true;
    }
    g.stroke();
  }

  draw(sel: NearMiss | null, t: number | null) {
    const g = this.c.getContext('2d')!, k = this.k;
    g.fillStyle = ROAD; g.fillRect(0, 0, this.c.width, this.c.height);
    g.lineCap = g.lineJoin = 'round';
    for (const tr of this.a.tracks) {
      const v = isVehicle(tr.kind);
      g.strokeStyle = v ? 'rgba(255,255,255,.09)' : 'rgba(255,255,255,.16)';
      g.lineWidth = v ? FOOTPRINT[tr.kind][1] * k : 2;
      this.path(g, tr);
    }
    g.strokeStyle = g.fillStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 3; // scale bar
    g.beginPath(); g.moveTo(24, this.c.height - 24); g.lineTo(24 + 5 * k, this.c.height - 24); g.stroke();
    g.font = '600 26px "Anek Latin Variable",sans-serif'; g.textAlign = 'left'; g.fillText('5 m', 24, this.c.height - 36);

    for (const n of this.a.nearMisses) {
      const on = n === sel;
      if (on && t !== null) continue;
      g.fillStyle = n.level === 'danger' ? RED : YELLOW;
      g.globalAlpha = on || !sel ? 1 : 0.85;
      g.beginPath(); g.arc(this.X(n.at.x), this.Y(n.at.y), on ? 34 : 14, 0, 7); g.fill();
      g.globalAlpha = 1;
      if (on) {
        g.fillStyle = n.level === 'danger' ? '#fff' : INK;
        g.font = '700 28px "Anek Latin Variable",sans-serif'; g.textAlign = 'center';
        g.fillText(this.label(n), this.X(n.at.x), this.Y(n.at.y) + 9);
      }
    }
    if (!sel || t === null) return;

    const ids = new Set([sel.vehicleId, ...sel.personIds]);
    for (const tr of this.a.tracks) {
      const p = posAt(tr, t), me = ids.has(tr.id);
      if (me) { g.strokeStyle = isVehicle(tr.kind) ? 'rgba(247,185,0,.55)' : 'rgba(255,255,255,.75)'; g.lineWidth = 4; this.path(g, tr, sel.t - 3, t); }
      if (!p) continue;
      g.globalAlpha = me ? 1 : 0.35;
      if (isVehicle(tr.kind)) {
        const v = velocity(tr.points, p.i), [L, W] = FOOTPRINT[tr.kind];
        g.save(); g.translate(this.X(p.x), this.Y(p.y)); g.rotate(Math.atan2(-v.y, v.x));
        g.fillStyle = YELLOW; g.beginPath(); g.roundRect((-L * k) / 2, (-W * k) / 2, L * k, W * k, 8); g.fill();
        g.fillStyle = INK; g.fillRect((L / 2 - Math.min(0.9, L * 0.3)) * k, (-W * k) / 2 + 5, 0.3 * k, W * k - 10); // windscreen marks the front
        g.restore();
      } else { g.fillStyle = '#fff'; g.beginPath(); g.arc(this.X(p.x), this.Y(p.y), (me ? 0.36 : 0.28) * k, 0, 7); g.fill(); }
      g.globalAlpha = 1;
    }
    if (Math.abs(t - sel.t) < 0.45) { g.strokeStyle = RED; g.lineWidth = 7; g.beginPath(); g.arc(this.X(sel.at.x), this.Y(sel.at.y), 0.9 * k + 10, 0, 7); g.stroke(); }
  }

  play(sel: NearMiss) {
    this.stop();
    const start = performance.now();
    const tick = () => {
      const t = sel.t - 3 + ((performance.now() - start) / 1000) * 0.8;
      if (t > sel.t + 2) return this.draw(sel, null);
      this.draw(sel, t);
      this.raf = requestAnimationFrame(tick);
    };
    tick();
  }
  stop() { cancelAnimationFrame(this.raf); }
}

export interface CardText { place: string; date: string; score: string; scoreLabel: string; verdict: string; summary: string; fixTitle: string; fixes: string[]; note: string }

/** A picture people can forward on WhatsApp. */
export async function shareCard(x: CardText, bad: boolean): Promise<Blob> {
  await document.fonts.ready;
  const c = document.createElement('canvas'), W = (c.width = 1080), H = (c.height = 1350), g = c.getContext('2d')!;
  const font = (w: number, s: number) => { g.font = `${w} ${s}px "Anek Latin Variable","Anek Devanagari Variable",sans-serif`; };
  const wrap = (s: string, px: number, y: number, max: number, lh: number, lines = 3) => {
    let line = '', n = 1;
    for (const word of s.split(' ')) {
      if (line && g.measureText(line + word).width > max) {
        if (n++ === lines) { g.fillText(`${line.trim()}…`, px, y); return y + lh; }
        g.fillText(line.trim(), px, y); y += lh; line = '';
      }
      line += `${word} `;
    }
    g.fillText(line.trim(), px, y);
    return y + lh;
  };
  g.fillStyle = bad ? RED : YELLOW; g.fillRect(0, 0, W, 660);
  g.fillStyle = PAPER; g.fillRect(0, 660, W, H - 660);
  g.fillStyle = bad ? '#fff' : INK;
  font(750, 46); g.fillText('HalfSecond', 72, 110);
  font(500, 38); wrap(`${x.place} · ${x.date}`, 72, 168, W - 144, 46, 1);
  font(750, 300); g.fillText(x.score, 60, 450);
  const right = 100 + g.measureText(x.score).width;
  font(500, 40); g.fillText(x.scoreLabel, right, 372);
  font(700, 72); wrap(x.verdict, right, 448, W - 60 - right, 76, 1);
  font(500, 40); wrap(x.summary, 72, 536, W - 144, 50, 3);
  g.fillStyle = INK; font(700, 48); g.fillText(x.fixTitle, 72, 756);
  let y = 840;
  x.fixes.forEach((f, i) => { font(700, 46); if (x.fixes.length > 1) g.fillText(`${i + 1}`, 72, y); font(500, 46); y = wrap(f, x.fixes.length > 1 ? 130 : 72, y, W - 210, 56, 2) + 24; });
  g.fillStyle = '#565d63'; font(450, 32); wrap(x.note, 72, 1232, W - 144, 42, 3);
  return new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('card'))), 'image/png'));
}
