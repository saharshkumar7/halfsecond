import type { Detection } from '../core/types';
import { COCO_KINDS } from './models';

export interface Letterbox { scale: number; srcW: number; srcH: number }

export function iou(a: Detection, b: Detection): number {
  const x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w), y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  return inter / (a.w * a.h + b.w * b.h - inter || 1);
}

/**
 * Non-maximum suppression. Vehicles suppress each other across classes, because one
 * auto-rickshaw is often reported as both "car" and "truck". A person never suppresses
 * a motorcycle (riders overlap their bikes).
 */
export function nms(dets: Detection[], thr = 0.5): Detection[] {
  const group = (d: Detection) =>
    d.kind === 'person' ? 0 : d.kind === 'bicycle' || d.kind === 'motorcycle' ? 1 : 2;
  const out: Detection[] = [];
  for (const d of [...dets].sort((a, b) => b.score - a.score)) {
    if (!out.some(o => group(o) === group(d) && iou(o, d) > thr)) out.push(d);
  }
  return out;
}

const clampBox = (d: Detection, W: number, H: number): Detection => {
  const x = Math.max(0, d.x), y = Math.max(0, d.y);
  return { ...d, x, y, w: Math.min(W, d.x + d.w) - x, h: Math.min(H, d.y + d.h) - y };
};

/** Decode raw YOLOX output [N, 85], which is relative to each anchor-free grid cell. */
export function decodeYolox(out: Float32Array, size: number, lb: Letterbox, thr: number): Detection[] {
  const dets: Detection[] = [];
  let i = 0;
  for (const stride of [8, 16, 32]) {
    const n = size / stride;
    for (let gy = 0; gy < n; gy++) {
      for (let gx = 0; gx < n; gx++, i += 85) {
        const obj = out[i + 4];
        if (obj < thr) continue;
        for (const key in COCO_KINDS) {
          const score = obj * out[i + 5 + Number(key)];
          if (score < thr) continue;
          const w = (Math.exp(out[i + 2]) * stride) / lb.scale;
          const h = (Math.exp(out[i + 3]) * stride) / lb.scale;
          const cx = ((out[i] + gx) * stride) / lb.scale;
          const cy = ((out[i + 1] + gy) * stride) / lb.scale;
          dets.push(clampBox({ kind: COCO_KINDS[key], score, x: cx - w / 2, y: cy - h / 2, w, h }, lb.srcW, lb.srcH));
        }
      }
    }
  }
  return nms(dets);
}

/**
 * Riders and passengers are part of their vehicle, not pedestrians. Without this step every
 * scooter would count as a permanent near-miss with its own rider.
 */
export function dropRiders(dets: Detection[]): Detection[] {
  const vehicles = dets.filter(d => d.kind !== 'person');
  return dets.filter(p => {
    if (p.kind !== 'person') return true;
    return !vehicles.some(v => {
      const ix = Math.min(p.x + p.w, v.x + v.w) - Math.max(p.x, v.x);
      const iy = Math.min(p.y + p.h, v.y + v.h) - Math.max(p.y, v.y);
      if (ix <= 0 || iy <= 0) return false;
      const inside = (ix * iy) / (p.w * p.h);
      if (v.kind === 'bicycle' || v.kind === 'motorcycle') {
        // Seated: centred over the bike, with feet above where the tyres touch the road.
        const centred = Math.abs(p.x + p.w / 2 - (v.x + v.w / 2)) < v.w * 0.4;
        return centred && ix / p.w > 0.6 && inside > 0.25 && p.y + p.h < v.y + v.h + p.h * 0.06;
      }
      return inside > 0.85 && p.y + p.h < v.y + v.h * 0.9;
    });
  });
}
