import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MODELS } from './models';

const dir = join(__dirname, '../../../public/models');

describe('3D models', () => {
  it('has one file per listed piece, and no file without a piece', () => {
    expect(readdirSync(dir).sort()).toEqual(
      Object.keys(MODELS)
        .map((slug) => `${slug}.glb`)
        .sort(),
    );
  });

  it('keeps every model light enough for mobile data (2 MB)', () => {
    for (const f of readdirSync(dir)) expect(statSync(join(dir, f)).size, f).toBeLessThan(2e6);
  });
});
