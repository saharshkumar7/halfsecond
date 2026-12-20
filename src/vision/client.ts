import type { Detection } from '../core/types';
import type { ModelId } from './models';

/** Talks to the detector in a background thread so the screen never freezes. */
export class DetectorClient {
  private worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  private waiting = new Map<number, { ok: (v: any) => void; no: (e: Error) => void }>();
  private id = 0;
  private loaded: ModelId | null = null;
  /** Which chip runs the detector, once it is loaded. */
  backend: 'webgpu' | 'wasm' | null = null;
  onProgress: (fraction: number) => void = () => {};

  constructor() {
    this.worker.onmessage = e => {
      if ('progress' in e.data) return this.onProgress(e.data.progress);
      const w = this.waiting.get(e.data.id);
      this.waiting.delete(e.data.id);
      if (e.data.error) w?.no(new Error(e.data.error)); else w?.ok(e.data.result);
    };
    this.worker.onerror = e => { for (const w of this.waiting.values()) w.no(new Error(e.message || 'Detector stopped')); this.waiting.clear(); };
  }

  private call<T>(msg: object, transfer: Transferable[] = []): Promise<T> {
    return new Promise((ok, no) => { const id = ++this.id; this.waiting.set(id, { ok, no }); this.worker.postMessage({ id, ...msg }, transfer); });
  }

  async load(model: ModelId) {
    if (this.loaded === model) return;
    this.backend = await this.call<'webgpu' | 'wasm'>({ type: 'load', model, base: new URL('./', document.baseURI).href });
    this.loaded = model;
  }
  detect(image: ImageBitmap) { return this.call<Detection[]>({ type: 'detect', image }, [image]); }
}
