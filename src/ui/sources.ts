import { at, boxesAt, rng, ROAD, type Scenario } from '../core/scenario';
import { toImage } from '../core/calibrate';
import { greyThumb, THUMB_H, THUMB_W } from '../core/steady';
import { FOOTPRINT, type Detection } from '../core/types';
import type { DetectorClient } from '../vision/client';

export type Drawable = HTMLVideoElement | HTMLCanvasElement;
/** `ms` is how long the detector took. The simulation has no detector, so it leaves it out. */
export interface Frame { t: number; dets: Detection[]; ms?: number }
/** Called with the moment now on screen, so outlines can be drawn to match it. */
export type OnView = (t: number) => void;

/** Anything that can feed road users into the near-miss engine. */
export interface Source {
  kind: 'camera' | 'file' | 'example';
  view: Drawable;
  width: number;
  height: number;
  duration: number | null;
  run(onFrame: (f: Frame) => void, onView: OnView): Promise<void>;
  stop(): void;
  /** A still picture near time t, or null when it is no longer available. */
  still(t: number): Promise<HTMLCanvasElement | null>;
  /** A tiny grey copy of the current picture. */
  thumb(): Float32Array;
  close(): void;
}

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const copy = (src: Drawable, w: number, h: number, max = 720) => {
  const k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height);
  return c;
};

const thumbs = (() => { const c = document.createElement('canvas'); c.width = THUMB_W; c.height = THUMB_H; return c.getContext('2d', { willReadFrequently: true })!; })();
function thumbOf(src: Drawable) {
  thumbs.imageSmoothingQuality = 'high';
  thumbs.drawImage(src, 0, 0, THUMB_W, THUMB_H);
  return greyThumb(thumbs.getImageData(0, 0, THUMB_W, THUMB_H).data);
}

abstract class VideoSource implements Source {
  abstract kind: 'camera' | 'file';
  view = Object.assign(document.createElement('video'), { muted: true, playsInline: true });
  protected stopped = false;
  duration: number | null = null;
  constructor(protected detector: DetectorClient) { this.view.setAttribute('playsinline', ''); }
  get width() { return this.view.videoWidth; }
  get height() { return this.view.videoHeight; }
  stop() { this.stopped = true; }
  thumb() { return thumbOf(this.view); }
  abstract run(onFrame: (f: Frame) => void, onView: OnView): Promise<void>;
  abstract still(t: number): Promise<HTMLCanvasElement | null>;
  abstract close(): void;

  /** Resolves with the time of the next new picture. */
  protected nextFrame(): Promise<number> {
    return new Promise(done => {
      const v = this.view as any;
      let over = false;
      const finish = (t: number) => { if (!over) { over = true; done(t); } };
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback((_: number, m: { mediaTime: number }) => finish(m.mediaTime));
      else requestAnimationFrame(() => finish(v.currentTime));
      setTimeout(() => finish(v.currentTime), 400); // paused, ended or hidden
    });
  }
  protected loaded() {
    return new Promise<void>((ok, no) => { if (this.view.readyState >= 2) ok(); else { this.view.onloadeddata = () => ok(); this.view.onerror = () => no(new Error('video')); } });
  }
}

export class FileSource extends VideoSource {
  kind = 'file' as const;
  private url: string;
  /** Fastest playback allowed. X-ray mode plays at normal speed so outlines sit on the picture. */
  fastest = 4;
  constructor(detector: DetectorClient, file: Blob) { super(detector); this.url = URL.createObjectURL(file); this.view.src = this.url; this.view.preload = 'auto'; }
  async open() {
    await this.loaded();
    if (!this.width) throw new Error('video');
    this.duration = Number.isFinite(this.view.duration) ? this.view.duration : null;
    return this;
  }
  async run(onFrame: (f: Frame) => void, onView: OnView) {
    const v = this.view, want = 7; // pictures checked per second of video
    let cost = 120, last = -1;
    await v.play();
    while (!this.stopped && !v.ended) {
      const t = await this.nextFrame();
      if (t <= last) { if (v.paused && !v.ended && document.visibilityState === 'visible') await v.play().catch(() => wait(200)); continue; }
      last = t;
      const t0 = performance.now();
      const dets = await this.detector.detect(await createImageBitmap(v));
      const ms = performance.now() - t0;
      cost = cost * 0.8 + ms * 0.2;
      onFrame({ t, dets, ms });
      onView(t);
      // Slow phones play the video slower instead of skipping moments.
      const rate = Math.max(0.1, Math.min(this.fastest, 1000 / (cost * 1.15 * want)));
      if (Math.abs(rate - v.playbackRate) / v.playbackRate > 0.2) v.playbackRate = rate;
    }
    v.pause();
  }
  async still(t: number) {
    const v = this.view;
    await new Promise<void>(ok => { v.onseeked = () => ok(); v.currentTime = Math.max(0, t); setTimeout(ok, 1500); });
    return copy(v, this.width, this.height);
  }
  close() { this.stopped = true; this.view.pause(); this.view.removeAttribute('src'); this.view.load(); URL.revokeObjectURL(this.url); }
}

export class CameraSource extends VideoSource {
  kind = 'camera' as const;
  private stream?: MediaStream;
  private recent: { t: number; c: HTMLCanvasElement }[] = [];
  private lock?: { release(): Promise<void> };
  async open() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
    this.view.srcObject = this.stream;
    await this.loaded();
    await this.view.play();
    this.lock = await (navigator as any).wakeLock?.request('screen').catch(() => undefined);
    return this;
  }
  async run(onFrame: (f: Frame) => void, onView: OnView) {
    const start = performance.now();
    let last = -1, kept = -1;
    while (!this.stopped) {
      await this.nextFrame();
      const t = (performance.now() - start) / 1000;
      if (t - last < 0.06) continue;
      last = t;
      if (t - kept > 0.25) { // only the last few seconds are held in memory, for near-miss pictures
        kept = t;
        this.recent.push({ t, c: copy(this.view, this.width, this.height, 560) });
        while (this.recent[0].t < t - 7) this.recent.shift();
      }
      const t0 = performance.now(), dets = await this.detector.detect(await createImageBitmap(this.view));
      onFrame({ t, dets, ms: performance.now() - t0 });
      onView(t);
    }
  }
  async still(t: number) {
    const best = [...this.recent].sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t))[0];
    return best && Math.abs(best.t - t) < 0.5 ? copy(best.c, best.c.width, best.c.height) : null;
  }
  close() { this.stopped = true; this.stream?.getTracks().forEach(x => x.stop()); this.lock?.release().catch(() => {}); this.recent = []; }
}

/** The built-in example: a drawn school gate run through the same engine as real video. */
export class ExampleSource implements Source {
  kind = 'example' as const;
  view = document.createElement('canvas');
  width: number; height: number; duration: number;
  /** Seconds of road time played per second. */
  speed = 5;
  private stopped = false;
  constructor(private scene: Scenario) {
    this.width = this.view.width = scene.width; this.height = this.view.height = scene.height; this.duration = scene.seconds;
    this.paint(this.view, 0);
  }
  async run(onFrame: (f: Frame) => void, onView: OnView) {
    const rand = rng(1); // fixed noise: the example gives the same result every time
    let t = 0, seen = 0, prev = performance.now();
    while (!this.stopped && seen < this.duration) {
      await wait(16);
      const now = performance.now();
      seen = Math.min(this.duration, seen + Math.min(0.5, ((now - prev) / 1000) * this.speed));
      prev = now;
      // Pictures are always checked every 0.1 s of road time, so playing slower never changes the result.
      while (t < seen) { t += 0.1; onFrame({ t, dets: boxesAt(this.scene, t, 0.015, rand) }); }
      this.paint(this.view, seen);
      onView(seen);
    }
  }
  stop() { this.stopped = true; }
  thumb() { return thumbOf(this.view); }
  async still(t: number) { const c = document.createElement('canvas'); c.width = this.width; c.height = this.height; this.paint(c, t); return c; }
  close() { this.stopped = true; }

  private paint(c: HTMLCanvasElement, t: number) {
    const g = c.getContext('2d')!, s = this.scene, cam = s.camera, W = s.width, H = s.height;
    const P = (x: number, y: number, up = 0) => toImage(cam, { x, y }, up) ?? { x: 0, y: 0 };
    const quad = (pts: { x: number; y: number }[], fill: string) => { g.fillStyle = fill; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.fill(); };
    const strip = (y1: number, y2: number, fill: string) => quad([P(-40, y1), P(40, y1), P(40, y2), P(-40, y2)], fill);
    g.fillStyle = '#c9d6dc'; g.fillRect(0, 0, W, H);
    strip(1, 60, '#b9b3a2'); strip(ROAD.from, ROAD.to, '#5b6066'); strip(ROAD.from - 0.2, ROAD.from, '#e9e7df'); strip(ROAD.to, ROAD.to + 0.2, '#e9e7df');
    for (let x = -24; x < 24; x += 3) quad([P(x, 9.55), P(x + 1.4, 9.55), P(x + 1.4, 9.7), P(x, 9.7)], '#e9e7df');
    const wall = ROAD.gateY + 1.6;
    for (const [a, b] of [[-40, -2.4], [2.4, 40]]) { quad([P(a, wall), P(b, wall), P(b, wall, 2.2), P(a, wall, 2.2)], '#d8c7a0'); quad([P(a, wall), P(b, wall), P(b, wall, 0.5), P(a, wall, 0.5)], '#9c4a36'); }
    for (const x of [-2.4, 2.4]) quad([P(x - 0.25, wall), P(x + 0.25, wall), P(x + 0.25, wall, 3), P(x - 0.25, wall, 3)], '#9c4a36');
    const order = s.actors.map(a => ({ a, p: at(a.path, t) })).filter(o => o.p).sort((m, n) => n.p!.y - m.p!.y);
    for (const { a, p } of order) {
      const { x, y } = p!;
      if (a.kind === 'person') {
        const foot = P(x, y), head = P(x, y, a.height), h = foot.y - head.y, w = h * 0.26, sway = Math.sin(t * 7 + a.id) * w * 0.22;
        g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.ellipse(foot.x, foot.y, w * 0.8, w * 0.25, 0, 0, 7); g.fill();
        g.strokeStyle = '#2c3e5c'; g.lineWidth = w * 0.36; g.beginPath(); g.moveTo(foot.x - sway, foot.y - 1); g.lineTo(foot.x, foot.y - h * 0.46); g.lineTo(foot.x + sway, foot.y - 1); g.stroke();
        g.fillStyle = a.color; g.beginPath(); g.roundRect(foot.x - w / 2, foot.y - h * 0.82, w, h * 0.4, w * 0.2); g.fill();
        g.fillStyle = '#8a5a3c'; g.beginPath(); g.arc(foot.x, foot.y - h * 0.91, h * 0.085, 0, 7); g.fill();
        g.fillStyle = '#1d1712'; g.beginPath(); g.arc(foot.x, foot.y - h * 0.935, h * 0.08, Math.PI, 0); g.fill();
        continue;
      }
      const [L, B] = FOOTPRINT[a.kind], y0 = y - B / 2, y1 = y + B / 2, base = a.kind === 'motorcycle' ? 0.25 : 0.35;
      const dir = Math.sign(a.path[1].x - a.path[0].x);
      quad([P(x - L / 2, y0), P(x + L / 2, y0), P(x + L / 2, y1), P(x - L / 2, y1)], 'rgba(0,0,0,.25)');
      const wheel = (wx: number) => { const q = P(wx, y0, 0.32), r = Math.abs(P(wx, y0).y - q.y); g.fillStyle = '#17191b'; g.beginPath(); g.arc(q.x, q.y, r, 0, 7); g.fill(); };
      if (a.kind === 'motorcycle') {
        wheel(x - 0.65); wheel(x + 0.65);
        quad([P(x - 0.75, y0, 0.45), P(x + 0.75, y0, 0.45), P(x + 0.5 * dir + 0.2, y0, 0.95), P(x - 0.5 * dir - 0.2, y0, 0.85)], a.color);
        quad([P(x - 0.3, y0, 0.8), P(x + 0.25, y0, 0.8), P(x + 0.25, y0, 1.35), P(x - 0.2, y0, 1.35)], '#4a6b57');
        const hd = P(x, y0, 1.5), r = Math.abs(P(x, y0, 1.35).y - hd.y); g.fillStyle = '#e9e7df'; g.beginPath(); g.arc(hd.x, hd.y, r, 0, 7); g.fill();
        continue;
      }
      const tall = a.height, body = a.kind === 'car' ? 0.95 : tall;
      quad([P(x - L / 2, y0, body), P(x + L / 2, y0, body), P(x + L / 2, y1, body), P(x - L / 2, y1, body)], a.color);
      quad([P(x - L / 2, y0, base), P(x + L / 2, y0, base), P(x + L / 2, y0, body), P(x - L / 2, y0, body)], a.color);
      if (a.kind === 'car') {
        quad([P(x - 1.3, y0, 0.9), P(x + 1.2, y0, 0.9), P(x + 0.8, y0 + 0.15, 1.5), P(x - 1, y0 + 0.15, 1.5)], '#2a3136');
        quad([P(x - 1, y0 + 0.15, 1.5), P(x + 0.8, y0 + 0.15, 1.5), P(x + 0.8, y1 - 0.15, 1.5), P(x - 1, y1 - 0.15, 1.5)], a.color);
      } else if (a.kind === 'bus') for (let i = 0; i < 7; i++) quad([P(x - L / 2 + 0.5 + i * 1.4, y0, 1.5), P(x - L / 2 + 1.6 + i * 1.4, y0, 1.5), P(x - L / 2 + 1.6 + i * 1.4, y0, 2.4), P(x - L / 2 + 0.5 + i * 1.4, y0, 2.4)], '#2a3136');
      else { const cx = x + dir * (L / 2 - 0.8); quad([P(cx - 0.8, y0, base), P(cx + 0.8, y0, base), P(cx + 0.8, y0, 2.6), P(cx - 0.8, y0, 2.6)], '#2f5d8a'); quad([P(cx - 0.4, y0, 1.6), P(cx + 0.6, y0, 1.6), P(cx + 0.6, y0, 2.3), P(cx - 0.4, y0, 2.3)], '#2a3136'); }
      wheel(x - L * 0.32); wheel(x + L * 0.32);
    }
  }
}
