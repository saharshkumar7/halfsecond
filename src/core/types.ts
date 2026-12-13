export type Kind = 'person' | 'bicycle' | 'motorcycle' | 'car' | 'bus' | 'truck';

/** Axis-aligned box in source-image pixels. */
export interface Detection {
  kind: Kind;
  score: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Pt { x: number; y: number }

/** One road user's position on the ground plane, in metres. */
export interface TrackPoint extends Pt { t: number }

export interface Track {
  id: number;
  kind: Kind;
  points: TrackPoint[];
}

export const isVehicle = (k: Kind) => k !== 'person' && k !== 'bicycle';

/** Typical footprint [length, width] in metres. */
export const FOOTPRINT: Record<Kind, [number, number]> = {
  person: [0.5, 0.5],
  bicycle: [1.7, 0.6],
  motorcycle: [2.0, 0.8],
  car: [4.0, 1.7],
  bus: [10.5, 2.5],
  truck: [7.5, 2.5],
};

/** Typical height in metres. */
export const HEIGHT: Record<Kind, number> = { person: 1.55, bicycle: 1.5, motorcycle: 1.5, car: 1.5, bus: 3.1, truck: 3.0 };
