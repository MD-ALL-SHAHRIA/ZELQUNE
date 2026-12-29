import { describe, expect, it } from 'vitest';
import { soldByPiece } from './finishes';

const piece = (value: string) => ({ options: { piece: value } });

describe('soldByPiece', () => {
  it('is true for a set with single pots', () => {
    expect(soldByPiece([piece('FULL_SET'), piece('SPIRAL')])).toBe(true);
    expect(soldByPiece([piece('SET_OF_10'), piece('ONE_COCOA')])).toBe(true);
  });
  it('is false for finishes, and for a set sold only whole', () => {
    expect(
      soldByPiece([{ options: { finish: 'WALNUT' } }, { options: { finish: 'NATURAL' } }]),
    ).toBe(false);
    expect(soldByPiece([piece('FULL_SET')])).toBe(false);
    expect(soldByPiece([{ options: {} }])).toBe(false);
  });
});
