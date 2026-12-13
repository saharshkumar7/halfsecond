import { Detector, type Backend } from './vision/detector';
import type { ModelId } from './vision/models';

const log = document.getElementById('log')!;
const q = new URLSearchParams(location.search);
const say = (s: string) => {
  log.textContent += '\n' + s;
  localStorage.bench = (localStorage.bench ?? '') + '\n' + s; // survives a crash
};
const base = new URL('./', location.href).href;

async function frame(clip: string, t: number) {
  const v = document.createElement('video');
  v.muted = true; v.src = `samples/${clip}`;
  await new Promise((r, j) => { v.onloadeddata = r; v.onerror = j; });
  v.currentTime = t;
  await new Promise(r => { v.onseeked = r; });
  return { bmp: await createImageBitmap(v), dur: v.duration };
}

const gpu = await (navigator as any).gpu?.requestAdapter();
say(`isolated=${crossOriginIsolated} threads=${navigator.hardwareConcurrency} gpu=${gpu ? `${gpu.info?.vendor} ${gpu.info?.architecture}` : 'none'}`);
const frames = [await frame('mixed.mp4', 12), await frame('mixed.mp4', 30), await frame('cars.mp4', 8)];
say(`clip ${frames[0].bmp.width}x${frames[0].bmp.height} ${frames[0].dur.toFixed(1)}s, cars ${frames[2].dur.toFixed(1)}s`);
const results: any[] = [];
for (const m of (q.get('m')?.split(',') ?? ['yolox_nano', 'yolox_tiny']) as ModelId[]) {
  for (const ep of (q.get('ep')?.split(',') ?? ['webgpu', 'wasm']) as Backend[]) {
    try {
      say(`start ${m} ${ep}`);
      const d = await Detector.load(m, base, undefined, [ep]);
      const times: number[] = [];
      let found: string[] = [];
      for (let i = 0; i < 15; i++) {
        const f = frames[i % 3].bmp, t0 = performance.now();
        const dets = await d.detect(f, f.width, f.height);
        times.push(performance.now() - t0);
        if (i < 3) found.push(dets.map(x => `${x.kind}:${x.score.toFixed(2)}`).join(',') || '-');
        if (i < 3 && m === 'yolox_tiny' && ep === 'webgpu') {
          const c = document.createElement('canvas'); c.width = f.width; c.height = f.height; c.style.width = '380px';
          const g = c.getContext('2d')!; g.drawImage(f, 0, 0); g.strokeStyle = 'lime'; g.lineWidth = 4; g.fillStyle = 'lime'; g.font = '22px sans-serif';
          for (const b of dets) { g.strokeRect(b.x, b.y, b.w, b.h); g.fillText(b.kind, b.x, b.y - 4); }
          document.getElementById('shots')!.append(c);
        }
      }
      times.sort((a, b) => a - b);
      const med = times[7];
      results.push({ m, ep, med });
      say(`${m} ${ep}: ${med.toFixed(0)} ms (${(1000 / med).toFixed(1)} fps)  ${found.join(' | ')}`);
    } catch (e) { say(`${m} ${ep}: FAILED ${String(e).slice(0, 200)}`); }
  }
}
say('DONE');
