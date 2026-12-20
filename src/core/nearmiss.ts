import { FOOTPRINT, HEIGHT, isVehicle, type Kind, type Pt, type Track, type TrackPoint } from './types';
import { calibrate, toGround, type Camera, type PersonSample } from './calibrate';
import type { PixelPoint, PixelTrack } from './tracker';

export type Level = 'danger' | 'close';

export interface NearMiss {
  /** Moment of the near-miss, seconds into the recording. */
  t: number;
  /** Seconds between the person and the vehicle using the same patch of road. */
  gap: number;
  /** Vehicle speed there, km/h. */
  speed: number;
  level: Level;
  vehicle: Kind;
  vehicleId: number;
  personIds: number[];
  at: Pt;
}

export interface Analysis {
  camera: Camera;
  tracks: Track[];
  people: number;
  vehicles: number;
  minutes: number;
  nearMisses: NearMiss[];
  /** Speed that 85% of vehicles stay under, km/h. */
  speed85: number | null;
  score: number;
  /** True when too little was seen to give any score. Silence must never read as safety. */
  early: boolean;
  /** False until enough people and time were observed for the score to mean much. */
  reliable: boolean;
}

const GAP_LIMIT = 3;       // seconds; beyond this nobody was in danger
const MIN_SPEED = 1.8;     // m/s; ignores parked and crawling vehicles
const BODY = 0.3;          // metres of clearance around a vehicle
const MAX_RANGE = 45;      // metres; farther than this, one pixel is too much road

function smooth(pts: TrackPoint[], win: number): TrackPoint[] {
  return pts.map(p => {
    let sx = 0, sy = 0, st = 0, n = 0;
    for (const q of pts) if (Math.abs(q.t - p.t) <= win) { sx += q.x; sy += q.y; st += q.t; n++; }
    // Re-centre on p.t so uneven sampling at the ends of a track does not bias the position.
    return n < 3 ? p : { t: st / n, x: sx / n, y: sy / n };
  }).filter((p, i, a) => i === 0 || p.t > a[i - 1].t + 1e-3);
}

function resample(pts: TrackPoint[], dt = 0.1): TrackPoint[] {
  const out: TrackPoint[] = [];
  if (pts.length < 2) return pts;
  let i = 0;
  for (let t = Math.ceil(pts[0].t / dt) * dt; t <= pts[pts.length - 1].t; t += dt) {
    while (pts[i + 1].t < t) i++;
    const a = pts[i], b = pts[i + 1], k = (t - a.t) / (b.t - a.t);
    out.push({ t, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
  }
  return out;
}

export function velocity(pts: TrackPoint[], i: number, half = 4): Pt {
  const a = pts[Math.max(0, i - half)], b = pts[Math.min(pts.length - 1, i + half)];
  const dt = b.t - a.t || 1;
  return { x: (b.x - a.x) / dt, y: (b.y - a.y) / dt };
}

interface Ends { t: number; near: number; left: number | null; right: number | null }

/**
 * Where a vehicle's two ends sit on the road. The outer side of a box (away from the middle of
 * the picture) is drawn by the near, upper corner of the vehicle; the inner side by the far,
 * lower corner. Treating both alike shifts a bus by a metre or more.
 */
function vehicleEnds(p: PixelPoint, cam: Camera, depthSize: number, tall: number, w: number): Ends | null {
  const g = toGround(cam, p.x, p.y);
  if (!g || g.y > MAX_RANGE) return null;
  const s = Math.sin(cam.tilt), c = Math.cos(cam.tilt);
  const outer = g.y * c + Math.max(0.2, cam.height - tall) * s;
  const inner = (g.y + depthSize) * c + cam.height * s;
  const x1 = p.x - p.w / 2, x2 = p.x + p.w / 2;
  return {
    t: p.t, near: g.y,
    left: x1 < w * 0.006 ? null : ((x1 - cam.cx) / cam.f) * (x1 < cam.cx ? outer : inner),
    right: x2 > w * 0.994 ? null : ((x2 - cam.cx) / cam.f) * (x2 > cam.cx ? outer : inner),
  };
}

function vehiclePath(tr: PixelTrack, cam: Camera, w: number, h: number): TrackPoint[] {
  const pts = tr.points.filter(p => p.y <= h * 0.99);
  if (pts.length < 4) return [];
  const a = pts[0], b = pts[pts.length - 1], [L, W] = FOOTPRINT[tr.kind];
  const across = Math.abs(b.x - a.x) > 1.5 * Math.abs(b.y - a.y);
  const depthSize = across ? W : L;
  const ends = pts.map(p => vehicleEnds(p, cam, depthSize, HEIGHT[tr.kind], w)).filter((e): e is Ends => !!e);
  // Prefer this vehicle's own length, measured whenever all of it was in frame.
  const seen = ends.filter(e => e.left !== null && e.right !== null).map(e => e.right! - e.left!).sort((p, q) => p - q);
  const typical = across ? L : W;
  const size = seen.length >= 3 ? Math.min(typical * 1.4, Math.max(typical * 0.6, seen[seen.length >> 1])) : typical;
  return ends.flatMap(e => {
    const y = e.near + depthSize / 2;
    if (e.left !== null && e.right !== null) return [{ t: e.t, x: (e.left + e.right) / 2, y }];
    if (e.left !== null) return [{ t: e.t, x: e.left + size / 2, y }];
    if (e.right !== null) return [{ t: e.t, x: e.right - size / 2, y }];
    return [];
  });
}

function personPath(tr: PixelTrack, cam: Camera, w: number, h: number): TrackPoint[] {
  return tr.points.flatMap(p => {
    // Boxes cut off by the picture edge do not show where the feet really are.
    if (p.y > h * 0.99 || p.x - p.w / 2 < w * 0.006 || p.x + p.w / 2 > w * 0.994) return [];
    const g = toGround(cam, p.x, p.y);
    return g && g.y < MAX_RANGE ? [{ t: p.t, ...g }] : [];
  });
}

/** Turns picture tracks into road tracks in metres. */
export function groundTracks(px: PixelTrack[], cam: Camera, w: number, h: number): Track[] {
  const out: Track[] = [];
  for (const tr of px) {
    const pts = isVehicle(tr.kind) ? vehiclePath(tr, cam, w, h) : personPath(tr, cam, w, h);
    if (pts.length < 4 || pts[pts.length - 1].t - pts[0].t < 0.5) continue;
    const points = resample(smooth(pts, 0.3));
    if (points.length >= 5) out.push({ id: tr.id, kind: tr.kind, points });
  }
  return out;
}

/**
 * Smallest time gap between a person standing somewhere and a moving vehicle covering that
 * same spot, before or after. Road-safety engineers call this post-encroachment time.
 */
export function pairGap(person: Track, veh: Track): Omit<NearMiss, 'level' | 'personIds'> | null {
  const [L, W] = FOOTPRINT[veh.kind];
  let best: { gap: number; i: number; j: number; s: number } | null = null;
  for (let j = 0; j < veh.points.length; j++) {
    const c = veh.points[j], v = velocity(veh.points, j), s = Math.hypot(v.x, v.y);
    if (s < MIN_SPEED) continue;
    const ux = v.x / s, uy = v.y / s;
    for (let i = 0; i < person.points.length; i++) {
      const p = person.points[i], gap = Math.abs(p.t - c.t);
      if (gap > GAP_LIMIT || (best && gap >= best.gap)) continue;
      const dx = p.x - c.x, dy = p.y - c.y;
      if (Math.abs(dx * ux + dy * uy) < L / 2 + BODY && Math.abs(dy * ux - dx * uy) < W / 2 + BODY) best = { gap, i, j, s };
    }
  }
  if (!best) return null;
  const p = person.points[best.i];
  return { t: Math.max(p.t, veh.points[best.j].t), gap: best.gap, speed: best.s * 3.6, vehicle: veh.kind, vehicleId: veh.id, at: { x: p.x, y: p.y } };
}

export interface LiveGap { personId: number; vehicleId: number; gap: number; /** Seconds until the vehicle gets there. */ reach: number; at: Pt; front: Pt }

/**
 * The gap that is about to happen, if the vehicle keeps its present course and speed: when it
 * reaches a spot, minus when the person was last on that spot. It settles on the same value
 * pairGap measures afterwards.
 */
export function liveGap(person: Track, veh: Track, now: number): LiveGap | null {
  const [L, W] = FOOTPRINT[veh.kind], i = veh.points.length - 1, v = velocity(veh.points, i), s = Math.hypot(v.x, v.y);
  if (s < MIN_SPEED) return null;
  const late = now - veh.points[i].t, c = { x: veh.points[i].x + v.x * late, y: veh.points[i].y + v.y * late }, ux = v.x / s, uy = v.y / s;
  const last = person.points[person.points.length - 1];
  const spots = now - last.t < 0.4 ? [...person.points, { ...last, t: now }] : person.points;
  let best: LiveGap | null = null;
  for (const p of spots) {
    const dx = p.x - c.x, dy = p.y - c.y, along = dx * ux + dy * uy;
    if (p.t > now || Math.abs(dy * ux - dx * uy) >= W / 2 + BODY || along <= -(L / 2 + BODY)) continue;
    const reach = (along - L / 2 - BODY) / s, gap = now + reach - p.t;
    if (reach <= 0) continue; // already there: that gap can be measured, not guessed
    if (reach > GAP_LIMIT || gap > GAP_LIMIT || (best && gap >= best.gap)) continue;
    best = { personId: person.id, vehicleId: veh.id, gap, reach, at: { x: p.x, y: p.y }, front: { x: c.x + (ux * L) / 2, y: c.y + (uy * L) / 2 } };
  }
  return best;
}

/** What to show right now: the gap just measured, or the one about to happen if that is smaller. */
export function gapNow(person: Track, veh: Track, now: number, hold = 1.2): LiveGap | null {
  const next = liveGap(person, veh, now), m = pairGap(person, veh);
  if (!m || m.t < now - hold || (next && next.gap < m.gap)) return next;
  const c = veh.points[veh.points.length - 1];
  return { personId: person.id, vehicleId: veh.id, gap: m.gap, reach: 0, at: m.at, front: { x: c.x, y: c.y } };
}

const meets = (p: Track, v: Track) => p.points[0].t <= v.points[v.points.length - 1].t + GAP_LIMIT && p.points[p.points.length - 1].t >= v.points[0].t - GAP_LIMIT;
/** How many person and vehicle pairs were on the road at about the same time, so had to be compared. */
export const pairsCompared = (tracks: Track[]) => {
  const people = tracks.filter(t => !isVehicle(t.kind));
  return tracks.filter(t => isVehicle(t.kind)).reduce((n, v) => n + people.filter(p => meets(p, v)).length, 0);
};

/** Under 1.5 s is the usual engineering cut-off for a serious conflict. */
const levelOf = (gap: number, speed: number): Level => (gap < 1.5 && (speed >= 12 || gap < 0.5) ? 'danger' : 'close');

export function findNearMisses(tracks: Track[]): NearMiss[] {
  const people = tracks.filter(t => !isVehicle(t.kind)), vehs = tracks.filter(t => isVehicle(t.kind));
  const out: NearMiss[] = [];
  for (const v of vehs) {
    const hits = people
      .filter(p => meets(p, v))
      .map(p => ({ id: p.id, m: pairGap(p, v) }))
      .filter((x): x is { id: number; m: NonNullable<typeof x.m> } => !!x.m)
      .sort((a, b) => a.m.t - b.m.t);
    // One vehicle passing one group is one near-miss, not one per child.
    let cur: NearMiss | null = null;
    for (const { id, m } of hits) {
      if (cur && m.t - cur.t < 2.5) {
        const ids: number[] = [...cur.personIds, id];
        if (m.gap < cur.gap) Object.assign(cur, m);
        cur.personIds = ids;
      } else out.push((cur = { ...m, personIds: [id], level: 'close' }));
    }
  }
  for (const n of out) n.level = levelOf(n.gap, n.speed);
  return out.sort((a, b) => a.t - b.t);
}

/** 100 is calm. Dangerous near-misses weigh three times as much as close ones, per 100 people. */
export function safetyScore(nm: NearMiss[], people: number): number {
  const weight = nm.reduce((s, n) => s + (n.level === 'danger' ? 3 : 1), 0);
  return Math.round(100 * Math.exp(-((100 * weight) / Math.max(people, 10)) / 25));
}

export function analyseTracks(tracks: Track[], camera: Camera, seconds: number): Analysis {
  const nearMisses = findNearMisses(tracks);
  const people = tracks.filter(t => !isVehicle(t.kind)).length; // walkers and cyclists
  const moving = tracks.filter(t => isVehicle(t.kind)).map(t => {
    const sp = t.points.map((_, i) => { const v = velocity(t.points, i); return Math.hypot(v.x, v.y) * 3.6; }).sort((a, b) => a - b);
    return sp[Math.floor(sp.length * 0.8)];
  }).filter(s => s > MIN_SPEED * 3.6).sort((a, b) => a - b);
  return {
    camera, tracks, people, nearMisses,
    vehicles: moving.length,
    minutes: seconds / 60,
    speed85: moving.length >= 3 ? moving[Math.floor((moving.length - 1) * 0.85)] : null,
    score: safetyScore(nearMisses, people),
    early: people < 10 || seconds < 60,
    reliable: people >= 30 && seconds >= 180,
  };
}

export function personSamples(px: PixelTrack[], w: number, h: number): PersonSample[] {
  return px.filter(t => t.kind === 'person' && t.points.length >= 4).flatMap(t => t.points
    .filter(p => p.y < h * 0.98 && p.y - p.h > h * 0.01 && p.x - p.w / 2 > w * 0.01 && p.x + p.w / 2 < w * 0.99 && p.h / p.w > 1.5)
    .map(p => ({ footX: p.x, footY: p.y, headY: p.y - p.h })));
}

export function analyse(px: PixelTrack[], w: number, h: number, seconds: number): Analysis {
  const cam = calibrate(personSamples(px, w, h), w, h);
  return analyseTracks(groundTracks(px, cam, w, h), cam, seconds);
}
