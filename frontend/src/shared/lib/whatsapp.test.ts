import { describe, expect, it } from 'vitest';
import { whatsappHref } from './whatsapp';

describe('whatsappHref', () => {
  it.each(['01906369088', '+880 1906-369088', '8801906369088'])(
    'links %s with the country code WhatsApp needs',
    (number) => {
      expect(whatsappHref('Hi', number)).toBe('https://wa.me/8801906369088?text=Hi');
    },
  );
});
