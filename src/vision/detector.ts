import type { Detection } from '../core/types';
import { MODELS, type ModelId } from './models';
import { decodeYolox, dropRiders } from './postprocess';
import type * as Ort from 'onnxruntime-web/webgpu';

export type Backend = 'webgpu' | 'wasm';

/** Finds road users in one picture. Runs entirely on the device. */
export class Detector {
  private ctx: OffscreenCanvasRenderingContext2D;
  private buf: Float32Array;

  private constructor(private ort: typeof Ort, private session: Ort.InferenceSession, readonly model: ModelId, readonly backend: Backend) {
    const { size } = MODELS[model];
    this.ctx = new OffscreenCanvas(size, size).getContext('2d', { willReadFrequently: true })!;
    this.buf = new Float32Array(3 * size * size);
  }

  /** Uses the GPU when the device has one, otherwise a smaller CPU-only runtime. */
  static async load(model: ModelId, baseUrl: string, onProgress?: (fraction: number) => void, prefer?: Backend[]): Promise<Detector> {
    const hasGpu = !!(await (navigator as any).gpu?.requestAdapter().catch(() => null));
    const bytes = await download(new URL(`models/${model}.onnx`, baseUrl).href, onProgress);
    let last: unknown;
    for (const ep of prefer ?? (hasGpu ? ['webgpu', 'wasm'] : ['wasm']) as Backend[]) {
      try {
        const ort = (ep === 'webgpu' ? await import('onnxruntime-web/webgpu') : await import('onnxruntime-web/wasm')) as typeof Ort;
        ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
        ort.env.logLevel = 'error';
        const session = await ort.InferenceSession.create(bytes, { executionProviders: [ep], graphOptimizationLevel: 'all' });
        const det = new Detector(ort, session, model, ep);
        const blank = new OffscreenCanvas(64, 64);
        blank.getContext('2d');
        await det.detect(blank, 64, 64); // warm-up compiles GPU shaders
        return det;
      } catch (e) { last = e; }
    }
    throw last;
  }

  async detect(src: CanvasImageSource, srcW: number, srcH: number, thr = 0.2): Promise<Detection[]> {
    const { size } = MODELS[this.model], px = size * size, b = this.buf;
    const scale = Math.min(size / srcW, size / srcH);
    this.ctx.fillStyle = 'rgb(114,114,114)';
    this.ctx.fillRect(0, 0, size, size);
    this.ctx.drawImage(src, 0, 0, Math.round(srcW * scale), Math.round(srcH * scale));
    const rgba = this.ctx.getImageData(0, 0, size, size).data;
    // YOLOX expects blue-green-red planes with raw 0..255 values.
    for (let i = 0, j = 0; i < px; i++, j += 4) { b[i] = rgba[j + 2]; b[i + px] = rgba[j + 1]; b[i + 2 * px] = rgba[j]; }
    const res = await this.session.run({ [this.session.inputNames[0]]: new this.ort.Tensor('float32', b, [1, 3, size, size]) });
    const out = res[this.session.outputNames[0]];
    const dets = dropRiders(decodeYolox(out.data as Float32Array, size, { scale, srcW, srcH }, thr));
    out.dispose();
    return dets;
  }
}

async function download(url: string, onProgress?: (f: number) => void): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`Could not load ${url} (${res.status})`);
  const total = Number(res.headers.get('content-length')) || 0, chunks: Uint8Array[] = [];
  let got = 0;
  for (const reader = res.body.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); got += value.length;
    if (total) onProgress?.(Math.min(1, got / total));
  }
  const out = new Uint8Array(got);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}
