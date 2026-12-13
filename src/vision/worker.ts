import { Detector } from './detector';
import type { ModelId } from './models';

let det: Detector | null = null;

self.onmessage = async (e: MessageEvent) => {
  const m = e.data as { id: number; type: 'load'; model: ModelId; base: string } | { id: number; type: 'detect'; image: ImageBitmap };
  try {
    if (m.type === 'load') {
      det = await Detector.load(m.model, m.base, fraction => self.postMessage({ progress: fraction }));
      self.postMessage({ id: m.id, result: det.backend });
    } else {
      const result = await det!.detect(m.image, m.image.width, m.image.height);
      m.image.close();
      self.postMessage({ id: m.id, result });
    }
  } catch (err) { self.postMessage({ id: m.id, error: String((err as Error)?.message ?? err) }); }
};
