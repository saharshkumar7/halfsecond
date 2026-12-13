import type { Kind } from '../core/types';

export type ModelId = 'yolox_nano' | 'yolox_tiny';

/** YOLOX, Apache-2.0, trained on COCO. Sizes are the one-time download. */
export const MODELS: Record<ModelId, { size: number; mb: number }> = {
  yolox_nano: { size: 416, mb: 3.5 },
  yolox_tiny: { size: 416, mb: 19 },
};

/** COCO class index -> the road users we care about. */
export const COCO_KINDS: Record<number, Kind> = {
  0: 'person', 1: 'bicycle', 2: 'car', 3: 'motorcycle', 5: 'bus', 7: 'truck',
};
