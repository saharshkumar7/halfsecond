import { FOOTPRINT, HEIGHT, type Detection, type Kind, type Track, type TrackPoint } from './types';
import { defaultCamera, toImage, type Camera } from './calibrate';

/**
 * A simulated school gate with known answers. It powers the in-app example and the accuracy
 * tests, because here we know exactly how close every pass was.
 */
export interface Actor { id: number; kind: Kind; height: number; path: TrackPoint[]; color: string }
export interface Scenario { actors: Actor[]; seconds: number; camera: Camera; width: number; height: number; planned: { gap: number; vehicleId: number }[] }

export function rng(seed: number) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function at(path: TrackPoint[], t: number): { x: number; y: number } | null {
  if (t < path[0].t || t > path[path.length - 1].t) return null;
  let i = 1;
  while (path[i].t < t) i++;
  const a = path[i - 1], b = path[i], k = (t - a.t) / (b.t - a.t || 1);
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}

const NEAR_LANE = 8, FAR_LANE = 11.2;
export const ROAD = { from: 6, to: 13, gateY: 15 };

/** @param fixed when true, shows the same gate after a speed breaker and zebra crossing. */
export function schoolGate(seed = 7, fixed = false): Scenario {
  const r = rng(seed), actors: Actor[] = [], planned: Scenario['planned'] = [];
  const width = 960, height = 540, seconds = 60;
  const camera: Camera = { ...defaultCamera(width, height), tilt: 0.3, height: 4.2, quality: 'good' };
  const shirts = ['#f4f1e8', '#dfe9f5', '#f4f1e8', '#c9dcf2'];
  let id = 1;
  const person = (path: TrackPoint[]) => actors.push({ id: id++, kind: 'person', height: 1.3 + r() * 0.45, path, color: shirts[Math.floor(r() * 4)] });
  const colors: Partial<Record<Kind, string[]>> = { car: ['#b8402f', '#3d5a80', '#d9d9d4'], truck: ['#c77a1b'], bus: ['#e3a917'], motorcycle: ['#2b2b2b', '#7b1e1e'] };
  const vehicle = (kind: Kind, t0: number, kmh: number, dir: 1 | -1) => {
    const v = kmh / 3.6, y = dir > 0 ? FAR_LANE : NEAR_LANE, span = 26;
    const pal = colors[kind]!;
    actors.push({ id, kind, height: HEIGHT[kind], color: pal[Math.floor(r() * pal.length)], path: [{ t: t0, x: -dir * span, y }, { t: t0 + (2 * span) / v, x: dir * span, y }] });
    return { id: id++, reach: (x: number) => t0 + (dir * x + span) / v, half: FOOTPRINT[kind][0] / 2 / v, y };
  };

  // People chatting by the gate and walking along the far footpath.
  for (let i = 0; i < 6; i++) { const x = -6 + i * 2.3 + r(), y = 14.3 + r() * 1.6; person([{ t: 0, x, y }, { t: seconds, x: x + r() - 0.5, y }]); }
  for (let i = 0; i < 10; i++) { const d = r() < 0.5 ? 1 : -1, t0 = i * 5.4 + r() * 2, y = 13.8 + r() * 0.7; person([{ t: t0, x: -d * 14, y }, { t: t0 + 22, x: d * 14, y }]); }
  // People on the near side, close to the camera.
  for (let i = 0; i < 5; i++) { const d = r() < 0.5 ? 1 : -1, t0 = 3 + i * 11, y = 4.9 + r() * 0.5; person([{ t: t0, x: -d * 4, y }, { t: t0 + 7, x: d * 4, y }]); }

  const plan: [Kind, number, number, 1 | -1, number][] = fixed
    ? [['car', 6, 17, -1, 4.5], ['motorcycle', 14, 18, 1, 5], ['truck', 22, 14, -1, 4.2], ['car', 32, 16, 1, 5], ['motorcycle', 41, 19, -1, 2.4], ['bus', 50, 13, 1, 4.5]]
    : [['car', 6, 34, -1, 1.1], ['motorcycle', 14, 42, 1, 0.7], ['truck', 22, 28, -1, 0.5], ['car', 32, 31, 1, 2.3], ['motorcycle', 41, 45, -1, 0.9], ['bus', 50, 24, 1, 4.5]];
  for (const [kind, t, kmh, dir, gap] of plan) {
    const x = fixed ? -0.5 + r() : -5 + r() * 10;
    const v = vehicle(kind, t - 26 / (kmh / 3.6), kmh, dir);
    const pass = v.reach(x), walk = 1.25;
    const edge = FOOTPRINT[kind][1] / 2 + 0.3, run = 2.6;
    for (let g = 0; g < (kind === 'truck' ? 3 : 1); g++) {
      // Either the child hurries out of the lane `gap` seconds before the vehicle arrives,
      // or steps into it `gap` seconds after the vehicle has gone.
      const before = g === 0 && kind !== 'car' && !fixed;
      const tc = before ? pass - v.half - gap - edge / run : pass + v.half + gap + g * 0.5 + edge / walk;
      const gx = x + g * 0.5, tStart = tc - (14 - v.y) / walk;
      person([{ t: tStart - 4, x: gx + 2, y: 14.4 }, { t: tStart, x: gx, y: 14 }, { t: tc, x: gx, y: v.y }, { t: tc + (v.y - 5) / (before ? run : walk), x: gx, y: 5 }]);
    }
    planned.push({ gap, vehicleId: v.id });
  }
  return { actors, seconds, camera, width, height, planned };
}

/** What a perfect detector would report at time t, with optional measurement noise (fraction of box size). */
export function boxesAt(s: Scenario, t: number, noise = 0, rand: () => number = Math.random): Detection[] {
  const out: Detection[] = [];
  for (const a of s.actors) {
    const p = at(a.path, t);
    if (!p) continue;
    const [L, W] = FOOTPRINT[a.kind];
    const alongX = a.kind !== 'person';
    const hx = (alongX ? L : W) / 2, hy = (alongX ? W : L) / 2;
    let x1 = Infinity, x2 = -Infinity, y1 = Infinity, y2 = -Infinity, ok = true;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const up of [0, a.height]) {
      // A walker's box is feet to head, with no depth.
      const q = toImage(s.camera, { x: p.x + sx * hx, y: p.y + (alongX ? sy * hy : 0) }, up);
      if (!q) { ok = false; continue; }
      x1 = Math.min(x1, q.x); x2 = Math.max(x2, q.x); y1 = Math.min(y1, q.y); y2 = Math.max(y2, q.y);
    }
    if (!ok) continue;
    const n = () => (rand() + rand() + rand() - 1.5) * noise * 1.4;
    const w = x2 - x1, h = y2 - y1;
    x1 += n() * w; x2 += n() * w; y1 += n() * h; y2 += n() * h;
    x1 = Math.max(0, x1); y1 = Math.max(0, y1); x2 = Math.min(s.width, x2); y2 = Math.min(s.height, y2);
    if (x2 - x1 < 5 || y2 - y1 < 8) continue;
    out.push({ kind: a.kind, score: 0.9, x: x1, y: y1, w: x2 - x1, h: y2 - y1 });
  }
  return out;
}

/** Ground truth tracks, sampled finely. */
export function truth(s: Scenario): Track[] {
  return s.actors.map(a => {
    const points: TrackPoint[] = [];
    for (let t = Math.max(0, a.path[0].t); t <= Math.min(s.seconds, a.path[a.path.length - 1].t); t += 0.1) { const p = at(a.path, t); if (p) points.push({ t, ...p }); }
    return { id: a.id, kind: a.kind, points };
  }).filter(t => t.points.length > 5);
}
