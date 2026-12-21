import { describe, expect, it } from 'vitest';
import { bn } from '@/i18n/dictionaries/bn';
import { en } from '@/i18n/dictionaries/en';
import { chatMessage, timelineSteps } from './product-copy';

describe('timelineSteps', () => {
  it('fills the lead time once the catalog has it', () => {
    const steps = timelineSteps(en.premium.timeline, 21, 'en');
    expect(steps[1]?.text).toBe('Made for you in 21 days');
    expect(steps[0]).toEqual(en.premium.timeline[0]);
  });
  it('uses Bangla digits on Bangla pages', () => {
    expect(timelineSteps(bn.premium.timeline, 21, 'bn')[1]?.text).toBe('২১ দিনে আপনার জন্য বানানো');
  });
  it('uses the default making time while the lead time is unknown', () => {
    expect(timelineSteps(en.premium.timeline, null, 'en')[1]?.text).toBe('Made for you in 7 days');
  });
  it('shows a range when the catalog has a shortest making time', () => {
    expect(timelineSteps(en.premium.timeline, 5, 'en', 3)[1]?.text).toBe(
      'Made for you in 3–5 days',
    );
    expect(timelineSteps(bn.premium.timeline, 5, 'bn', 3)[1]?.text).toBe(
      '৩–৫ দিনে আপনার জন্য বানানো',
    );
    // A shortest time at or above the longest is ignored.
    expect(timelineSteps(en.premium.timeline, 7, 'en', 7)[1]?.text).toBe('Made for you in 7 days');
  });
});

describe('chatMessage', () => {
  it('names the product in the prefilled message', () => {
    expect(chatMessage(en, 'Wave Shelf')).toBe('Hello Zelqune, I have a question about Wave Shelf');
    expect(chatMessage(bn, 'ওয়েভ শেলফ')).toContain('ওয়েভ শেলফ');
  });
});
