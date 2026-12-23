import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MODELS } from './models';

const dir = join(__dirname, '../../../public/models');
const rooms = join(dir, 'rooms');
const files = (d: string) =>
  readdirSync(d, { withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => f.name)
    .sort();

describe('3D models', () => {
  it('has one file per listed piece, and no file without a piece', () => {
    expect(files(dir)).toEqual(
      Object.keys(MODELS)
        .map((slug) => `${slug}.glb`)
        .sort(),
    );
  });

  it('keeps every model light enough for mobile data (2 MB)', () => {
    for (const f of files(dir)) expect(statSync(join(dir, f)).size, f).toBeLessThan(2e6);
  });

  it('has a camera file of each piece for Android and iPhone, light enough for mobile data', () => {
    const ar = join(dir, '../ar');
    expect(files(ar)).toEqual(
      Object.keys(MODELS)
        .flatMap((slug) => [`${slug}.glb`, `${slug}.usdz`])
        .sort(),
    );
    for (const f of files(ar)) expect(statSync(join(ar, f)).size, f).toBeLessThan(5e6);
  });

  it('has every room a piece stands in, each under 2 MB in all', () => {
    for (const room of new Set(Object.values(MODELS).map((m) => m!.room))) {
      const own = files(rooms).filter((f) => f.startsWith(room));
      expect(own).toEqual(
        expect.arrayContaining([`${room}.glb`, `${room}_day_near.webp`, `${room}_day_far.webp`]),
      );
      expect(
        own.reduce((n, f) => n + statSync(join(rooms, f)).size, 0),
        room,
      ).toBeLessThan(2e6);
    }
  });
});
