/**
 * Notices when the phone itself moves. Every distance depends on the camera staying put, so a
 * nudge must be reported instead of quietly spoiling the numbers.
 *
 * It compares tiny grey pictures with a reference. The median difference is used, so traffic
 * passing through part of the picture is ignored.
 */
export const THUMB_W = 64, THUMB_H = 36;
const REACH = 3;

export function greyThumb(rgba: Uint8ClampedArray): Float32Array {
  const g = new Float32Array(THUMB_W * THUMB_H);
  let sum = 0;
  for (let i = 0, j = 0; i < g.length; i++, j += 4) sum += g[i] = 0.3 * rgba[j] + 0.59 * rgba[j + 1] + 0.11 * rgba[j + 2];
  const mean = sum / g.length; // removes changes in exposure and clouds
  for (let i = 0; i < g.length; i++) g[i] -= mean;
  return g;
}

function difference(a: Float32Array, b: Float32Array, dx: number, dy: number): number {
  const d: number[] = [];
  for (let y = REACH; y < THUMB_H - REACH; y++) for (let x = REACH; x < THUMB_W - REACH; x++) d.push(Math.abs(a[y * THUMB_W + x] - b[(y + dy) * THUMB_W + x + dx]));
  d.sort((p, q) => p - q);
  // The 60th percentile keeps plain road and sky from hiding a shift in everything else.
  return d[Math.floor(d.length * 0.6)];
}

export class Steadiness {
  private ref: Float32Array | null = null;
  private strikes = 0;
  /** How many times the camera settled somewhere new. */
  moves = 0;

  /** Call about once a second. Returns true at the moment a move is confirmed. */
  push(now: Float32Array): boolean {
    if (!this.ref) { this.ref = now; return false; }
    const still = difference(this.ref, now, 0, 0);
    let best = still;
    if (still > 2.5) for (let dy = -REACH; dy <= REACH; dy++) for (let dx = -REACH; dx <= REACH; dx++) best = Math.min(best, difference(this.ref, now, dx, dy));
    const nudged = still > 2.5 && best < still * 0.6, swung = still > 22;
    this.strikes = nudged || swung ? this.strikes + 1 : 0;
    if (this.strikes < 3) return false;
    this.strikes = 0; this.ref = now; this.moves++;
    return true;
  }
}
