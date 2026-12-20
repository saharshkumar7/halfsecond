import { describe, expect, it, vi } from 'vitest';
import { accuracyOf, applyReview, byVehicle, riskiest, stoppingDistance, timeline, whatIf, type Review } from '../src/core/insights';
import { analyseTracks, safetyScore, type NearMiss } from '../src/core/nearmiss';
import { schoolGate, truth } from '../src/core/scenario';
import { greyThumb, Steadiness, THUMB_H, THUMB_W } from '../src/core/steady';
import { groupGates, toCsv, type SavedCheck } from '../src/ui/store';

const nm = (t: number, speed = 30, level: NearMiss['level'] = 'danger', vehicle: NearMiss['vehicle'] = 'car'): NearMiss => ({ t, gap: 0.8, speed, level, vehicle, vehicleId: t, personIds: [1], at: { x: 0, y: 0 } });

describe('stopping distance', () => {
  it('matches the textbook formula', () => {
    expect(stoppingDistance(36)).toBeCloseTo(10 * 1.5 + 100 / 14, 5);
    expect(stoppingDistance(0)).toBe(0);
  });
  it('reports only vehicles above the limit, and no change when nobody was', () => {
    const w = whatIf([nm(1, 40), nm(2, 15)], 20)!;
    expect(w.affected).toBe(1); expect(w.after).toBeLessThan(w.before);
    const same = whatIf([nm(1, 15)], 20)!;
    expect(same.affected).toBe(0); expect(same.after).toBe(same.before);
    expect(whatIf([], 20)).toBeNull();
  });
});

describe('when and who', () => {
  it('keeps every near-miss and covers the whole recording', () => {
    for (const secs of [12, 60, 61, 185, 900, 7200]) {
      const list = [0, 0.3, 0.5, 0.99, 1].map(k => nm(k * secs)), b = timeline(list, secs);
      expect(b.length).toBeLessThanOrEqual(11);
      expect(b.reduce((s, x) => s + x.danger + x.close, 0)).toBe(list.length);
      expect(b[b.length - 1].to).toBeCloseTo(secs);
    }
  });
  it('names a riskiest stretch only when one stands out', () => {
    expect(riskiest(timeline([nm(5), nm(6), nm(50)], 60))!.from).toBe(0);
    expect(riskiest(timeline([nm(5), nm(50)], 60))).toBeNull();
    expect(riskiest(timeline([], 60))).toBeNull();
  });
  it('counts vehicles in near-misses', () => expect(byVehicle([nm(1), nm(2, 30, 'close', 'truck'), nm(3)])[0]).toEqual({ kind: 'car', n: 2 }));
});

describe('human review', () => {
  const s = schoolGate(7), a = analyseTracks(truth(s), s.camera, s.seconds);
  it('rescores without the rejected near-misses and can be undone', () => {
    const r: Review = { verdicts: new Map([[a.nearMisses[0], false], [a.nearMisses[1], true]]), missed: 2 };
    const b = applyReview(a, r);
    expect(b.nearMisses).toHaveLength(a.nearMisses.length - 1);
    expect(b.score).toBe(safetyScore(b.nearMisses, a.people));
    expect(b.score).toBeGreaterThan(a.score);
    expect(accuracyOf(r)).toEqual({ checked: 2, right: 1, missed: 2 });
    expect(applyReview(a, { verdicts: new Map(), missed: 0 }).score).toBe(a.score);
  });
});

describe('phone moved', () => {
  // A textured street, seen through a window that can be shifted, with an optional bus in front.
  const tex = (x: number, y: number) => 90 + 60 * Math.sin(x * 0.45 + y * 0.2) + 40 * Math.sin(x * 0.13 - y * 0.6);
  const view = (dx: number, o: { bus?: number; light?: number; noise?: number } = {}) => {
    const px = new Uint8ClampedArray(THUMB_W * THUMB_H * 4);
    for (let y = 0; y < THUMB_H; y++) for (let x = 0; x < THUMB_W; x++) {
      const bus = o.bus !== undefined && x >= o.bus && x < o.bus + 22 && y > 8 && y < 30;
      const v = (bus ? 220 : tex(x + dx, y)) + (o.light ?? 0) + (o.noise ?? 0) * (Math.random() - 0.5);
      px.set([v, v, v, 255], (y * THUMB_W + x) * 4);
    }
    return greyThumb(px);
  };
  it('stays quiet through traffic, noise and changing light', () => {
    const s = new Steadiness();
    for (let i = 0; i < 60; i++) s.push(view(0, { bus: (i * 5) % 80 - 10, light: Math.sin(i / 5) * 18, noise: 6 }));
    expect(s.moves).toBe(0);
  });
  it('reports one nudge once', () => {
    const s = new Steadiness();
    for (let i = 0; i < 10; i++) s.push(view(0, { noise: 6 }));
    for (let i = 0; i < 20; i++) s.push(view(2, { noise: 6 }));
    expect(s.moves).toBe(1);
  });
  it('reports a swing to a different view', () => {
    const s = new Steadiness();
    for (let i = 0; i < 5; i++) s.push(view(0));
    for (let i = 0; i < 10; i++) s.push(view(31));
    expect(s.moves).toBe(1);
  });
});

describe('saved checks', () => {
  const c = (place: string, when: number): SavedCheck => ({ id: String(when), place, when, score: 50, nearMisses: 1, danger: 1, people: 40, vehicles: 9, minutes: 5, speed85: 30, early: false });
  it('groups spellings of one place and leaves unnamed checks out', () => {
    const g = groupGates([c('Main Gate', 1), c(' main  gate ', 3), c('', 4), c('Back gate', 2)]);
    expect(g.map(x => [x.place, x.checks.length])).toEqual([['main  gate', 2], ['Back gate', 1]]);
  });
  it('writes spreadsheet rows that cannot run as formulas', () => {
    expect(toCsv([['=HYPERLINK("x")', 'a,b', -3, null]])).toBe(`"'=HYPERLINK(""x"")","a,b",-3,`);
  });
});

describe('wording', () => {
  it('has the same blanks to fill in English and Hindi', async () => {
    vi.stubGlobal('document', { documentElement: {} });
    const { all } = await import('../src/ui/i18n'), blanks = (s: string) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort();
    for (const k of Object.keys(all.en) as (keyof typeof all.en)[]) {
      expect(all.hi[k], k).toBeTruthy();
      expect(blanks(all.hi[k]), k).toEqual(blanks(all.en[k]));
    }
  });
});
