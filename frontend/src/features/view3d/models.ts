/**
 * Pieces with a 3D view: `public/models/<slug>.glb`, made from the print files (docs/3d-models.md).
 * Wall pieces have none: they are cut from wood and use "See it on your wall".
 */
export type RoomName = 'bedside' | 'window' | 'desk';

export interface Model3d {
  /** The room it stands in: lamps by the bed, plants at the window, the rest on a desk. */
  room: RoomName;
  /** Lamps: the bulb's height as a share of the lamp's height. */
  bulb?: number;
  /** Where the close-up looks (else the upper middle), left to right (-1 to 1) and up (0 to 1). */
  focus?: [aside: number, up: number];
}

/** Raise it when a model file changes, so browsers fetch the new one. */
export const MODELS_VERSION = 4;

export const MODELS: Record<string, Model3d | undefined> = {
  'ember-lamp': { room: 'bedside', bulb: 0.5, focus: [-0.35, 0.66] },
  'velora-lamp': { room: 'bedside', bulb: 0.55 },
  'velora-mini-lamp': { room: 'bedside', bulb: 0.55 },
  'mallow-lamp': { room: 'bedside', bulb: 0.66, focus: [0.3, 0.55] },
  'arbora-lamp': { room: 'bedside', bulb: 0.42 },
  'lamp-no-03': { room: 'bedside', bulb: 0.65, focus: [0.35, 0.42] },
  'crescent-planter-set': { room: 'window', focus: [-0.4, 0.6] },
  'drape-tulip-planter-duo': { room: 'window', focus: [-0.5, 0.6] },
  'spiral-tide-planter-pair': { room: 'window', focus: [0.5, 0.55] },
  'fairy-tree-planter': { room: 'window' },
  'desk-organizer': { room: 'desk' },
  'ghost-pen-cup': { room: 'desk' },
};
