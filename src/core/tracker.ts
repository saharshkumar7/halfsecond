import type { Detection, Kind } from './types';
import { iou } from '../vision/postprocess';

export interface PixelPoint { t: number; x: number; y: number; w: number; h: number }
export interface PixelTrack { id: number; kind: Kind; points: PixelPoint[] }

interface Live extends PixelTrack {
  box: Detection;
  vx: number; vy: number;
  votes: Partial<Record<Kind, number>>;
}

const family = (k: Kind) => (k === 'person' ? 0 : k === 'bicycle' || k === 'motorcycle' ? 1 : 2);

/** ByteTrack-style tracker: confident boxes are matched first, then weak ones keep tracks alive. */
export class Tracker {
  private live: Live[] = [];
  private done: PixelTrack[] = [];
  private nextId = 1;
  private last = -Infinity;

  constructor(private high = 0.45, private maxGap = 1.0) {}

  update(dets: Detection[], t: number) {
    if (t <= this.last) return;
    this.last = t;
    const strong = dets.filter(d => d.score >= this.high), weak = dets.filter(d => d.score < this.high);
    const free = new Set(this.live);
    const unmatched = this.match(strong, free, t, 0.1);
    this.match(weak, free, t, 0.3);
    for (const d of unmatched) {
      this.live.push({ id: this.nextId++, kind: d.kind, points: [pt(d, t)], box: d, vx: 0, vy: 0, votes: { [d.kind]: d.score } });
    }
    this.live = this.live.filter(tr => {
      if (t - tr.points[tr.points.length - 1].t <= this.maxGap) return true;
      this.done.push(tr);
      return false;
    });
  }

  private match(dets: Detection[], free: Set<Live>, t: number, minSim: number): Detection[] {
    const pairs: { s: number; d: Detection; tr: Live }[] = [];
    for (const tr of free) {
      const dt = t - tr.points[tr.points.length - 1].t;
      const p = { ...tr.box, x: tr.box.x + tr.vx * dt, y: tr.box.y + tr.vy * dt };
      for (const d of dets) {
        if (family(d.kind) !== family(tr.kind)) continue;
        const dist = Math.hypot(d.x + d.w / 2 - p.x - p.w / 2, d.y + d.h - p.y - p.h);
        const reach = (d.h + p.h + d.w + p.w) / 4;
        const ratio = Math.min(d.h, p.h) / Math.max(d.h, p.h);
        if (ratio < 0.5) continue;
        // Overlap when available, otherwise nearness: small far-away boxes may not overlap.
        const s = Math.max(iou(d, p), 0.6 * (1 - dist / (reach * (0.8 + dt))));
        if (s > minSim) pairs.push({ s, d, tr });
      }
    }
    pairs.sort((a, b) => b.s - a.s);
    const used = new Set<Detection>();
    for (const { d, tr } of pairs) {
      if (used.has(d) || !free.has(tr)) continue;
      used.add(d); free.delete(tr);
      const prev = tr.points[tr.points.length - 1], dt = Math.max(1e-3, t - prev.t);
      const k = tr.points.length < 3 ? 0.7 : 0.35;
      tr.vx += k * ((d.x + d.w / 2 - prev.x) / dt - tr.vx);
      tr.vy += k * ((d.y + d.h - prev.y) / dt - tr.vy);
      tr.box = d;
      tr.points.push(pt(d, t));
      tr.votes[d.kind] = (tr.votes[d.kind] ?? 0) + d.score;
      tr.kind = (Object.entries(tr.votes) as [Kind, number][]).sort((a, b) => b[1] - a[1])[0][0];
    }
    return dets.filter(d => !used.has(d));
  }

  /** Tracks currently in view, for drawing. */
  active(t: number) { return this.live.filter(tr => t - tr.points[tr.points.length - 1].t < 0.35 && tr.points.length > 1); }
  all(): PixelTrack[] { return [...this.done, ...this.live]; }
}

/** Anchor is the bottom centre: where the road user touches the ground. */
const pt = (d: Detection, t: number): PixelPoint => ({ t, x: d.x + d.w / 2, y: d.y + d.h, w: d.w, h: d.h });
