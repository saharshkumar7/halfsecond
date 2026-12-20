import { describe, expect, it } from 'vitest';
import { calibrate, toGround, toImage, defaultCamera, PERSON_HEIGHT, type PersonSample } from '../src/core/calibrate';
import { analyse, findNearMisses, gapNow, groundTracks, liveGap, pairGap, pairsCompared, safetyScore } from '../src/core/nearmiss';
import { boxesAt, schoolGate, truth } from '../src/core/scenario';
import { Tracker } from '../src/core/tracker';
import { dropRiders, nms } from '../src/vision/postprocess';
import type { Detection, Track } from '../src/core/types';

const seeded = (s: number) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const line = (id: number, kind: Track['kind'], t0: number, x0: number, y0: number, vx: number, vy: number, n = 60): Track =>
  ({ id, kind, points: Array.from({ length: n }, (_, i) => ({ t: t0 + i / 10, x: x0 + (vx * i) / 10, y: y0 + (vy * i) / 10 })) });

describe('road distances without setup', () => {
  it('maps road to picture and back', () => {
    const cam = { ...defaultCamera(1280, 720), tilt: 0.35, height: 4 };
    const p = toImage(cam, { x: 2, y: 12 })!, g = toGround(cam, p.x, p.y)!;
    expect(g.x).toBeCloseTo(2, 5); expect(g.y).toBeCloseTo(12, 5);
  });
  for (const [tilt, height] of [[0.1, 1.5], [0.3, 4], [0.6, 8]]) {
    it(`recovers a camera ${height} m up tilted ${tilt} rad from people of mixed height`, () => {
      const cam = { ...defaultCamera(1280, 720), tilt, height }, r = seeded(3), s: PersonSample[] = [];
      for (let i = 0; i < 400; i++) {
        const g = { x: (r() - 0.5) * 8, y: 4 + r() * 16 }, tall = PERSON_HEIGHT * (0.85 + r() * 0.3);
        const a = toImage(cam, g)!, b = toImage(cam, g, tall)!;
        if (a.y < 720 && b.y > 0) s.push({ footX: a.x, footY: a.y, headY: b.y });
      }
      const got = calibrate(s, 1280, 720);
      expect(got.quality).toBe('good');
      for (const z of [6, 12]) { // a 1 m step on the road must come out near 1 m
        const a = toImage(cam, { x: 0, y: z })!, b = toImage(cam, { x: 1, y: z })!;
        const ga = toGround(got, a.x, a.y)!, gb = toGround(got, b.x, b.y)!;
        expect(Math.abs(gb.x - ga.x - 1)).toBeLessThan(0.12);
        expect(Math.abs(ga.y - z) / z).toBeLessThan(0.15);
      }
    });
  }
});

describe('time gap', () => {
  it('measures the gap when a car crosses just behind a child', () => {
    // Child at x=0 walks through y=0 at t=3. The car's nose reaches the child's line later.
    const child = line(1, 'person', 0, 0, -3, 0, 1), car = line(2, 'car', 0, -40, 0, 8, 0);
    // Nose plus clearance at x=0 when -40+8t+2.3=0 => t=4.71. Child clears y=+1.15 at t=4.15.
    expect(pairGap(child, car)!.gap).toBeCloseTo(0.56, 0);
    expect(pairGap(child, car)!.speed).toBeCloseTo(28.8, 1);
  });
  it('ignores parked vehicles and distant passes', () => {
    expect(pairGap(line(1, 'person', 0, 0, -3, 0, 1), line(2, 'car', 0, 0, 0, 0, 0))).toBeNull();
    expect(pairGap(line(1, 'person', 0, 0, 9, 1, 0), line(2, 'car', 0, -40, 0, 8, 0))).toBeNull();
  });
  it('foretells the gap that is measured afterwards', () => {
    const child = line(1, 'person', 0, 0, -3, 0, 1), car = line(2, 'car', 0, -40, 0, 8, 0), real = pairGap(child, car)!.gap;
    const upTo = (t: Track, now: number): Track => ({ ...t, points: t.points.filter(p => p.t <= now) });
    const at = (now: number) => liveGap(upTo(child, now), upTo(car, now), now);
    expect(at(1)).toBeNull(); // the child has not reached the car's path yet
    for (const now of [4.2, 4.4, 4.6]) expect(Math.abs(at(now)!.gap - real)).toBeLessThan(0.15);
    expect(at(4.2)!.reach).toBeGreaterThan(at(4.6)!.reach);
    expect(liveGap(child, line(3, 'car', 0, 0, 9, 8, 0), 3)).toBeNull();
    expect(Math.abs(gapNow(upTo(child, 5.2), upTo(car, 5.2), 5.2)!.gap - real)).toBeLessThan(0.11); // frozen once it has happened
    expect(gapNow(child, car, 9)).toBeNull();
    expect(pairsCompared([child, car, line(4, 'person', 60, 0, 0, 0, 1)])).toBe(1);
  });
  it('counts one vehicle passing a group once', () => {
    const car = line(9, 'car', 0, -40, 0, 8, 0);
    const nm = findNearMisses([car, ...[0, 0.5, 1].map((x, i) => line(i + 1, 'person', 0, x, -3, 0, 1))]);
    expect(nm).toHaveLength(1); expect(nm[0].personIds).toHaveLength(3);
  });
});

describe('detections', () => {
  const d = (kind: Detection['kind'], x: number, y: number, w: number, h: number, score = 0.9): Detection => ({ kind, x, y, w, h, score });
  it('keeps a scooter rider out of the pedestrian count but keeps the walker beside it', () => {
    const bike = d('motorcycle', 100, 140, 80, 60);
    expect(dropRiders([bike, d('person', 120, 90, 40, 95), d('person', 200, 90, 35, 112)]).filter(x => x.kind === 'person')).toHaveLength(1);
  });
  it('merges one vehicle reported as two types', () => expect(nms([d('car', 0, 0, 100, 100), d('truck', 4, 2, 100, 100, 0.6)])).toHaveLength(1));
});

describe('whole pipeline on a simulated school gate', () => {
  it('scripts the gaps it claims to', () => {
    const s = schoolGate(7), real = findNearMisses(truth(s));
    for (const p of s.planned.filter(p => p.gap < 3)) expect(Math.abs(real.find(n => n.vehicleId === p.vehicleId)!.gap - p.gap)).toBeLessThan(0.15);
  });
  const run = (seed: number, noise: number, fps: number, fixed = false) => {
    const s = schoolGate(seed, fixed), tr = new Tracker(), r = seeded(seed + 99);
    for (let t = 0; t <= s.seconds; t += 1 / fps) tr.update(boxesAt(s, t, noise, r).filter(() => r() > noise), t);
    return { s, res: analyse(tr.all(), s.width, s.height, s.seconds), real: findNearMisses(truth(s)) };
  };
  for (const [name, noise, fps] of [['clean', 0, 12], ['noisy', 0.03, 10], ['slow phone', 0.03, 6]] as const) {
    it(`finds the true near-misses: ${name}`, () => {
      let found = 0, total = 0, extra = 0; const gapErr: number[] = [], spErr: number[] = [];
      for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
        const { res, real } = run(seed, noise, fps);
        const left = [...res.nearMisses];
        for (const n of real) {
          const i = left.findIndex(m => Math.abs(m.t - n.t) < 1.6 && m.vehicle === n.vehicle);
          total++;
          if (i >= 0) { found++; gapErr.push(Math.abs(left[i].gap - n.gap)); spErr.push(Math.abs(left[i].speed - n.speed) / n.speed); left.splice(i, 1); }
        }
        extra += left.length;
      }
      const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
      console.log(`${name}: found ${found}/${total}, false ${extra}, gap error ${mean(gapErr).toFixed(2)} s, speed error ${(100 * mean(spErr)).toFixed(0)}%`);
      expect(found / total).toBeGreaterThanOrEqual(0.9);
      expect(extra / total).toBeLessThanOrEqual(0.1);
      expect(mean(gapErr)).toBeLessThan(0.25);
      expect(mean(spErr)).toBeLessThan(0.15);
    });
  }
  it('settles on the true gap while the road is being watched', () => {
    let shown = 0, total = 0; const err: number[] = [];
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const { s, res } = run(seed, 0.015, 10), tr = new Tracker(), r = seeded(seed + 99), seen: { t: number; kind: string; gap: number }[] = [];
      for (let t = 0.1; t <= s.seconds; t += 0.1) {
        tr.update(boxesAt(s, t, 0.015, r), t);
        const road = groundTracks(tr.all().filter(x => x.points[x.points.length - 1].t > t - 3.2).map(x => ({ ...x, points: x.points.filter(p => p.t > t - 3.2) })), res.camera, s.width, s.height);
        for (const v of road.filter(x => x.kind !== 'person')) for (const p of road.filter(x => x.kind === 'person')) { const g = gapNow(p, v, t); if (g) seen.push({ t, kind: v.kind, gap: g.gap }); }
      }
      for (const n of findNearMisses(truth(s))) {
        total++;
        const mine = seen.filter(x => x.kind === n.vehicle && Math.abs(x.t - n.t) < 1.5);
        if (mine.length) { shown++; err.push(Math.min(...mine.map(x => Math.abs(x.gap - n.gap)))); }
      }
    }
    const mean = err.reduce((x, y) => x + y, 0) / err.length;
    console.log(`live gap: shown for ${shown}/${total}, ${mean.toFixed(2)} s from the truth on average`);
    expect(shown / total).toBeGreaterThan(0.85); expect(mean).toBeLessThan(0.2);
  });
  it('scores the gate higher after the fix', () => expect(run(7, 0.02, 10, true).res.score).toBeGreaterThan(run(7, 0.02, 10).res.score + 20));
  it('scores a gate with no near-misses 100', () => expect(safetyScore([], 50)).toBe(100));
});
