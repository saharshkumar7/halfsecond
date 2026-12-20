import { toImage, type Camera } from '../core/calibrate';
import type { Fix } from '../core/fixes';
import { gapNow, groundTracks, velocity, type LiveGap } from '../core/nearmiss';
import type { PixelTrack } from '../core/tracker';
import { isVehicle, type Pt, type Track } from '../core/types';
import { calm, el } from './dom';
import { t, type Key } from './i18n';
import { boxAt, INK, RED, YELLOW } from './pictures';
import { fixTitle } from './result';

const KEY = 'halfsecond.xray';
/** On for the example, which exists to show the idea. Off while filming, until someone asks for it. */
export const xrayWanted = (isExample: boolean) => { try { const v = localStorage.getItem(KEY); return v === null ? isExample : v === '1'; } catch { return isExample; } };
export const rememberXray = (on: boolean) => { try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* private mode */ } };

const STEPS = ['see', 'follow', 'measure', 'judge', 'advise'] as const;
type Step = (typeof STEPS)[number];
const LOOK_BACK = 3.2;

/**
 * Shows the engine's own working while it runs: the metre grid it worked out, each vehicle's
 * speed and path, and the gap it expects between a person and a vehicle at the same spot.
 * Nothing here is decoration. Every number is one the engine is using at that moment.
 */
export class XRay {
  private value = new Map<Step, HTMLElement>();
  private dot = new Map<Step, { e: HTMLElement; at: number }>();
  private said = new Map<Step, string>();
  private area: { x1: number; x2: number; y1: number; y2: number } | null = null;

  constructor(private w: number, private h: number) {}

  panel(): HTMLElement {
    return el('div', { class: 'xray' },
      el('ol', {}, ...STEPS.map(s => {
        const v = el('span', {}, this.said.get(s) ?? t('xWait')), e = el('i', { 'aria-hidden': 'true' });
        this.value.set(s, v); this.dot.set(s, { e, at: 0 });
        return el('li', {}, e, el('b', {}, t(`x_${s}` as Key)), v);
      })),
      el('p', { class: 'note' }, t('xNote')));
  }

  private say(s: Step, text: string) {
    this.said.set(s, text);
    const v = this.value.get(s), d = this.dot.get(s), now = performance.now();
    if (v && v.textContent !== text) v.textContent = text;
    if (d && !calm && now - d.at > 450) { d.at = now; d.e.animate([{ background: YELLOW }, { background: INK }], 420); }
  }

  /** After each picture. `ms` and `chip` are missing for the simulation, which uses no detector. */
  saw(found: number, following: number, total: number, ms?: number, chip?: 'webgpu' | 'wasm' | null) {
    this.say('see', ms === undefined ? t('xSim', { n: found }) : t('xSee', { n: found, ms: Math.round(ms), chip: t(chip === 'webgpu' ? 'xGpu' : 'xCpu') }));
    this.say('follow', t('xFollow', { n: following, total }));
  }

  /** After each full check of the road, about once a second. */
  judged(cam: Camera, tracks: Track[], pairs: number, ms: number, nearMisses: number, fix: Fix | undefined) {
    this.say('measure', t(cam.quality === 'good' ? 'xMeasure' : 'xRough', { h: cam.height.toFixed(1), deg: Math.round((cam.tilt * 180) / Math.PI) }));
    this.say('judge', t('xJudge', { n: pairs, ms: ms < 1 ? '<1' : Math.round(ms), found: nearMisses }));
    this.say('advise', fix && nearMisses ? t('xAdvise', { fix: fixTitle(fix.id, 'school') }) : t('xAdviseWait'));
    // The grid covers the stretch of road where people and vehicles were actually seen.
    const pts = tracks.flatMap(tr => tr.points.filter((_, i) => i % 5 === 0));
    if (pts.length < 10) return;
    const q = (v: number[], p: number) => v.sort((a, b) => a - b)[Math.floor((v.length - 1) * p)];
    const y1 = Math.floor(q(pts.map(p => p.y), 0.04)), y2 = Math.ceil(q(pts.map(p => p.y), 0.96)), x1 = Math.floor(q(pts.map(p => p.x), 0.04)), x2 = Math.ceil(q(pts.map(p => p.x), 0.96));
    this.area = { y1, y2: Math.min(y2, y1 + 16), x1: Math.max(x1, -14), x2: Math.min(x2, 14) };
  }

  /** The smallest expected gap in front of each moving vehicle, closest first. */
  gaps(all: PixelTrack[], cam: Camera | null, now: number): { gaps: LiveGap[]; vehicles: Track[] } {
    if (!cam) return { gaps: [], vehicles: [] };
    const recent = all.filter(tr => tr.points[tr.points.length - 1].t > now - LOOK_BACK)
      .map(tr => ({ ...tr, points: tr.points.filter(p => p.t > now - LOOK_BACK && p.t <= now + 1e-6) }));
    const road = groundTracks(recent, cam, this.w, this.h), people = road.filter(r => !isVehicle(r.kind)), moved = road.filter(r => isVehicle(r.kind));
    const vehicles = moved.filter(r => r.points[r.points.length - 1].t > now - 0.5);
    const gaps = moved.flatMap(v => people.map(p => gapNow(p, v, now)).filter((g): g is LiveGap => !!g).sort((a, b) => a.gap - b.gap).slice(0, 1)).sort((a, b) => a.gap - b.gap);
    return { gaps, vehicles };
  }

  draw(c: HTMLCanvasElement, active: PixelTrack[], cam: Camera | null, now: number, hot: Set<number>, live: { gaps: LiveGap[]; vehicles: Track[] }) {
    if (c.width !== this.w) c.width = this.w;
    if (c.height !== this.h) c.height = this.h;
    const g = c.getContext('2d')!, px = this.w / (c.clientWidth || this.w); // one screen pixel, in picture pixels
    g.clearRect(0, 0, this.w, this.h);
    g.lineCap = g.lineJoin = 'round';
    const P = (p: Pt) => (cam ? toImage(cam, p) : null);
    const line = (pts: (Pt | null)[]) => { g.beginPath(); let on = false; for (const p of pts) { if (!p) { on = false; continue; } if (on) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); on = true; } g.stroke(); };

    if (cam && this.area) {
      const { x1, x2, y1, y2 } = this.area;
      g.strokeStyle = YELLOW; g.globalAlpha = 0.5; g.lineWidth = px;
      for (let x = x1; x <= x2; x++) line([P({ x, y: y1 }), P({ x, y: y2 })]);
      for (let y = y1; y <= y2; y++) line([P({ x: x1, y }), P({ x: x2, y })]);
      g.globalAlpha = 1;
    }
    for (const tr of active) {
      const b = boxAt(tr, now), danger = hot.has(tr.id), veh = isVehicle(tr.kind);
      const path = tr.points.filter(p => p.t > now - 2 && p.t <= now);
      g.strokeStyle = danger ? RED : veh ? YELLOW : '#fff';
      g.globalAlpha = 0.75; g.lineWidth = (veh ? 3 : 1.5) * px; line([...path, b]); g.globalAlpha = 1;
      g.lineWidth = (danger ? 3.5 : 1.75) * px; g.strokeRect(b.x - b.w / 2, b.y - b.h, b.w, b.h);
    }
    for (const v of live.vehicles) {
      const tr = active.find(a => a.id === v.id), s = velocity(v.points, v.points.length - 1), kmh = Math.hypot(s.x, s.y) * 3.6;
      if (!tr || kmh < 6) continue;
      const b = boxAt(tr, now), left = Math.max(0, b.x - b.w / 2), right = Math.min(this.w, b.x + b.w / 2);
      this.tag(g, `${Math.round(kmh)} km/h`, (left + right) / 2, b.y - b.h - 13 * px, 14 * px, INK, '#fff');
    }
    for (const gap of live.gaps.slice(0, 3)) {
      const a = P(gap.front), b = P(gap.at);
      if (!a || !b) continue;
      const bad = gap.gap < 1.5, r = 13 * px;
      g.strokeStyle = bad ? RED : YELLOW; g.lineWidth = 4 * px;
      if (live.vehicles.some(v => v.id === gap.vehicleId)) line([a, b]);
      g.beginPath(); g.ellipse(b.x, b.y, r, r * 0.4, 0, 0, 7); g.stroke();
      this.tag(g, `${gap.gap.toFixed(1)} s`, b.x, b.y + 26 * px, 20 * px, bad ? RED : YELLOW, bad ? '#fff' : INK);
    }
  }

  private tag(g: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, back: string, ink: string) {
    g.font = `700 ${size}px "Anek Latin Variable",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = g.measureText(s).width + size * 0.8, h = size * 1.4;
    const cx = Math.max(w / 2, Math.min(this.w - w / 2, x)), cy = Math.max(h / 2, Math.min(this.h - h / 2, y));
    g.fillStyle = back; g.beginPath(); g.roundRect(cx - w / 2, cy - h / 2, w, h, size * 0.2); g.fill();
    g.fillStyle = ink; g.fillText(s, cx, cy + size * 0.06);
    g.textBaseline = 'alphabetic';
  }
}
