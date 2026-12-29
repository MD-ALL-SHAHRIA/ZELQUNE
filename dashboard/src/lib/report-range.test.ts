import { describe, expect, it } from 'vitest';
import { rangeWith } from './report-range';

describe('rangeWith', () => {
  const december = { from: '2026-12-01', to: '2026-12-29' };
  it('widens to an older receipt and keeps what was shown', () => {
    expect(rangeWith(december, '2026-11-13')).toEqual({ from: '2026-11-13', to: '2026-12-29' });
  });
  it('widens to a later date', () => {
    expect(rangeWith(december, '2027-01-02')).toEqual({ from: '2026-12-01', to: '2027-01-02' });
  });
  it('shows just the month of a date more than a year away', () => {
    expect(rangeWith(december, '2025-02-10')).toEqual({ from: '2025-02-01', to: '2025-02-28' });
  });
});
