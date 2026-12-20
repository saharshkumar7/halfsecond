import { safetyScore, type Analysis, type NearMiss } from './nearmiss';
import type { Kind } from './types';

// ---------- Stopping distance ----------

/** Seconds a driver typically takes to notice and reach the brake. */
export const REACT = 1.5;
/** Firm braking on a dry road, m/s². A wet road is worse. */
export const BRAKE = 7;

/** Metres covered between seeing a child and standing still. */
export function stoppingDistance(kmh: number): number {
  const v = kmh / 3.6;
  return v * REACT + (v * v) / (2 * BRAKE);
}

export interface WhatIf { fastest: number; before: number; after: number; affected: number }

/**
 * What a lower speed would change for the vehicles that were actually filmed in near-misses.
 * It answers with stopping distance, which is plain physics. It does not claim a number of
 * near-misses or crashes avoided, because the video cannot show that.
 */
export function whatIf(nm: NearMiss[], cap: number): WhatIf | null {
  if (!nm.length) return null;
  const fastest = Math.max(...nm.map(n => n.speed));
  return {
    fastest,
    before: stoppingDistance(fastest),
    after: stoppingDistance(Math.min(fastest, cap)),
    affected: nm.filter(n => n.speed > cap).length,
  };
}

// ---------- When and who ----------

export interface Bucket { from: number; to: number; danger: number; close: number }

/** Splits the recording into at most ten equal, round-numbered stretches. */
export function timeline(nm: NearMiss[], seconds: number): Bucket[] {
  const step = [10, 15, 30, 60, 120, 300, 600, 900, 1800].find(s => seconds / s <= 10) ?? 3600;
  const out: Bucket[] = [];
  for (let from = 0; from < seconds - 0.5; from += step) out.push({ from, to: Math.min(seconds, from + step), danger: 0, close: 0 });
  for (const n of nm) { const b = out[Math.min(out.length - 1, Math.floor(n.t / step))]; if (b) b[n.level]++; }
  return out;
}

/** The single worst stretch, or null when no stretch clearly stands out. */
export function riskiest(buckets: Bucket[]): Bucket | null {
  const sum = (b: Bucket) => b.danger + b.close, s = [...buckets].sort((a, b) => sum(b) - sum(a));
  return s.length > 1 && sum(s[0]) >= 2 && sum(s[0]) > sum(s[1]) ? s[0] : null;
}

export function byVehicle(nm: NearMiss[]): { kind: Kind; n: number }[] {
  const m = new Map<Kind, number>();
  for (const n of nm) m.set(n.vehicle, (m.get(n.vehicle) ?? 0) + 1);
  return [...m].map(([kind, n]) => ({ kind, n })).sort((a, b) => b.n - a.n);
}

// ---------- Human review ----------

export interface Review {
  /** What a person said about each near-miss: true means it was real. */
  verdicts: Map<NearMiss, boolean>;
  /** Near-misses the person saw and the app did not. */
  missed: number;
}

/** Drops near-misses a person rejected and scores the rest again. */
export function applyReview(a: Analysis, r: Review): Analysis {
  const nearMisses = a.nearMisses.filter(n => r.verdicts.get(n) !== false);
  return { ...a, nearMisses, score: safetyScore(nearMisses, a.people) };
}

export interface Accuracy { checked: number; right: number; missed: number }
export const accuracyOf = (r: Review): Accuracy => ({ checked: r.verdicts.size, right: [...r.verdicts.values()].filter(Boolean).length, missed: r.missed });
