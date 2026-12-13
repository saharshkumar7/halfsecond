import type { Pt } from './types';

/**
 * Works out real road distances with no setup from the user.
 *
 * People are roughly the same height everywhere, so how tall they look at different places in
 * the picture reveals the camera's height and tilt. With those two numbers any pixel on the
 * road can be turned into metres.
 */
export interface Camera {
  /** Focal length in pixels. */
  f: number;
  cx: number;
  cy: number;
  /** Downward tilt, radians. */
  tilt: number;
  /** Camera height above the road, metres. */
  height: number;
  /** "good" when enough people were seen at varied distances; otherwise distances are rough. */
  quality: 'good' | 'rough';
}

export interface PersonSample { footX: number; footY: number; headY: number }

/** Average height of a mixed crowd of schoolchildren and adults. Scales every distance linearly. */
export const PERSON_HEIGHT = 1.55;
/** Typical phone main camera in video mode (about 27 mm equivalent). */
const FOCAL_RATIO = 0.75;

export function toGround(cam: Camera, x: number, y: number): Pt | null {
  const v = (y - cam.cy) / cam.f, s = Math.sin(cam.tilt), c = Math.cos(cam.tilt);
  const down = s + v * c;
  if (down < 0.01) return null; // at or above the horizon
  return { x: (cam.height * ((x - cam.cx) / cam.f)) / down, y: (cam.height * (c - v * s)) / down };
}

/** Projects a point `up` metres above the road back into the picture. */
export function toImage(cam: Camera, p: Pt, up = 0): Pt | null {
  const s = Math.sin(cam.tilt), c = Math.cos(cam.tilt), drop = cam.height - up;
  const depth = p.y * c + drop * s;
  if (depth < 0.2) return null;
  return { x: cam.cx + (cam.f * p.x) / depth, y: cam.cy + (cam.f * (drop * c - p.y * s)) / depth };
}

export function defaultCamera(w: number, h: number): Camera {
  return { f: FOCAL_RATIO * Math.max(w, h), cx: w / 2, cy: h / 2, tilt: 0.2, height: 2.5, quality: 'rough' };
}

/** Takes an even share from near, middle and far, so one big crowd cannot outvote everyone else. */
function balance(samples: PersonSample[]): PersonSample[] {
  const s = [...samples].sort((a, b) => a.footY - b.footY);
  const lo = s[Math.floor(s.length * 0.01)].footY, hi = s[Math.floor(s.length * 0.99)].footY;
  const bins: PersonSample[][] = Array.from({ length: 12 }, () => []);
  for (const p of s) bins[Math.max(0, Math.min(11, Math.floor((12 * (p.footY - lo)) / (hi - lo || 1))))].push(p);
  return bins.flatMap(b => { const k = Math.max(1, b.length / 24); return Array.from({ length: Math.floor(b.length / k) }, (_, i) => b[Math.floor(i * k)]); });
}

export function calibrate(samples: PersonSample[], w: number, h: number): Camera {
  const base = defaultCamera(w, h);
  if (samples.length < 8) return base;
  const use = balance(samples);

  const cost = (tilt: number, height: number) => {
    const cam = { ...base, tilt, height };
    const errs = use.map(s => {
      const g = toGround(cam, s.footX, s.footY);
      const head = g && toImage(cam, g, PERSON_HEIGHT);
      if (!head) return 3;
      return Math.abs(Math.log(Math.max(1, s.footY - head.y) / Math.max(1, s.footY - s.headY)));
    });
    // Trimming ignores cropped or hidden people. The small priors only break ties when everyone
    // stands at the same distance and the picture alone cannot decide.
    errs.sort((p, q) => p - q);
    const keep = errs.slice(0, Math.ceil(errs.length * 0.75));
    return keep.reduce((a, e) => a + e, 0) / keep.length
      + 0.006 * Math.abs(Math.log(height / 2.5)) + 0.06 * Math.max(0, tilt - 0.45);
  };

  let best = { tilt: base.tilt, height: base.height, c: Infinity };
  const search = (t0: number, t1: number, h0: number, h1: number, n: number) => {
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const tilt = t0 + ((t1 - t0) * i) / n, height = h0 * (h1 / h0) ** (j / n), c = cost(tilt, height);
      if (c < best.c) best = { tilt, height, c };
    }
  };
  search(-0.1, 1.2, 0.8, 16, 36);
  for (const r of [0.05, 0.015]) search(best.tilt - r, best.tilt + r, best.height * (1 - 2 * r), best.height * (1 + 2 * r), 12);

  const ys = use.map(s => s.footY).sort((a, b) => a - b);
  const spread = (ys[Math.floor(ys.length * 0.9)] - ys[Math.floor(ys.length * 0.1)]) / h;
  return { ...base, tilt: best.tilt, height: best.height, quality: spread > 0.08 && best.c < 0.15 ? 'good' : 'rough' };
}
