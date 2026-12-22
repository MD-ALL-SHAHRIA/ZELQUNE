/**
 * Pieces with a 3D view: `public/models/<slug>.glb`, made from the print files (docs/3d-models.md).
 * Wall pieces have none: they are cut from wood and use "See it on your wall".
 */
export interface Model3d {
  /** Lamps: the bulb's height as a share of the lamp's height. */
  bulb?: number;
}

export const MODELS: Record<string, Model3d | undefined> = {
  'ember-lamp': { bulb: 0.5 },
  'velora-lamp': { bulb: 0.55 },
  'velora-mini-lamp': { bulb: 0.55 },
  'mallow-lamp': { bulb: 0.66 },
  'arbora-lamp': { bulb: 0.42 },
  'lamp-no-03': { bulb: 0.65 },
  'crescent-planter-set': {},
  'drape-tulip-planter-duo': {},
  'spiral-tide-planter-pair': {},
  'fairy-tree-planter': {},
  'desk-organizer': {},
  'ghost-pen-cup': {},
};
