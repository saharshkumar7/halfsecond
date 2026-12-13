import type { Analysis } from './nearmiss';
import { isVehicle } from './types';

export type FixId = 'slow' | 'zebra' | 'stagger' | 'heavy' | 'bikes' | 'warden' | 'signs';
export interface Fix { id: FixId; vars: Record<string, number>; cost: 'free' | 'low' | 'medium' }

/** Speed road-safety bodies recommend where children and traffic mix. */
export const SAFE_SPEED = 30;

/** Picks the fixes that match what was actually seen, most useful first. */
export function recommend(a: Analysis): Fix[] {
  const nm = a.nearMisses, n = nm.length;
  if (!n && (a.speed85 ?? 0) < SAFE_SPEED) return [];
  const out: (Fix & { weight: number })[] = [];
  const add = (id: FixId, weight: number, cost: Fix['cost'], vars: Record<string, number> = {}) => out.push({ id, weight, cost, vars });
  const share = (f: (m: (typeof nm)[number]) => boolean) => (n ? nm.filter(f).length : 0);

  const fast = Math.round(a.speed85 ?? Math.max(0, ...nm.map(m => m.speed)));
  if (fast >= 25) add('slow', 2 + Math.max(0, fast - 25) / 10, 'medium', { speed: fast });

  // Most near-misses within 4 m of one another: is there one place where people cross?
  const cluster = Math.max(0, ...nm.map(m => share(o => Math.hypot(o.at.x - m.at.x, o.at.y - m.at.y) < 4)));
  if (n >= 2) add('zebra', 1.5 + (2 * cluster) / n, 'low', { n: cluster, total: n });
  if (n) add('warden', 1.6, 'free', { n });

  const heavy = share(m => m.vehicle === 'truck' || m.vehicle === 'bus');
  if (heavy) add('heavy', 1.8 + (2 * heavy) / n, 'free', { n: heavy });
  const bikes = share(m => m.vehicle === 'motorcycle');
  if (bikes >= 2 && bikes / n >= 0.35) add('bikes', 1 + (2 * bikes) / n, 'low', { n: bikes, total: n });

  const walkers = a.tracks.filter(t => !isVehicle(t.kind));
  const crowd = Math.max(0, ...nm.map(m => walkers.filter(p => p.points[0].t <= m.t && p.points[p.points.length - 1].t >= m.t).length));
  if (crowd >= 10) add('stagger', 1.2 + crowd / 15, 'free', { n: crowd });
  add('signs', 0.8, 'low');
  return out.sort((x, y) => y.weight - x.weight).slice(0, 3);
}
