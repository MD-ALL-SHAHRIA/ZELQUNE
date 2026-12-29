import { describe, expect, it } from 'vitest';
import {
  blankDraft,
  localPhone,
  manualSource,
  missing,
  type OrderDraft,
  takaField,
  toBody,
} from './manual-order';

const VARIANT = '0b6f0a3e-7f2a-4c35-9a5e-2f1d0c1b2a3e';
const ready = (over: Partial<OrderDraft> = {}): OrderDraft => ({
  ...blankDraft(),
  name: 'Rahim',
  phone: '01712345678',
  items: [{ variantId: VARIANT, qty: 1 }],
  area: 'mirpur',
  line: 'House 1, Road 2',
  ...over,
});

describe('manual orders', () => {
  it('reads a phone number however it was pasted', () => {
    for (const text of [
      '01712345678',
      '+880 1712-345678',
      '8801712345678',
      '008801712345678',
      '০১৭১২৩৪৫৬৭৮',
    ])
      expect(localPhone(text)).toBe('01712345678');
    for (const text of ['', '0171234567', '01212345678', '017123456789'])
      expect(localPhone(text)).toBeNull();
  });

  it('says what is still missing, first thing first', () => {
    expect(missing(blankDraft(), null)).toMatch(/mobile number/);
    expect(missing(ready({ area: '' }), null)).toMatch(/area/);
    expect(missing(ready({ line: '' }), null)).toMatch(/house and road/);
    expect(missing(ready({ line: '', delivery: 'PICKUP' }), null)).toBeNull();
    expect(missing(ready(), 256900)).toBeNull();
  });

  it('bKash needs an amount within the total and a transaction ID', () => {
    const bkash = { method: 'BKASH_MANUAL' as const, paid: '500', trxId: '8N7A 6B5C4D' };
    expect(missing(ready({ ...bkash, paid: '' }), 256900)).toMatch(/amount/);
    expect(missing(ready({ ...bkash, paid: '3000' }), 256900)).toMatch(/more than the total/);
    expect(missing(ready({ ...bkash, trxId: '12' }), 256900)).toMatch(/transaction ID/);
    expect(missing(ready(bkash), 256900)).toBeNull();
    expect(toBody(ready(bkash))).toMatchObject({ paidPaisa: 50000, trxId: '8N7A 6B5C4D' });
  });

  it('cash orders never carry leftovers from the bKash fields', () => {
    expect(toBody(ready({ paid: '500', trxId: 'ABCDEF' }))).toMatchObject({
      paymentMethod: 'COD',
      paidPaisa: null,
      trxId: null,
    });
  });

  it('an empty delivery fee uses the shop fee; 0 is free delivery', () => {
    expect(toBody(ready()).shippingFeePaisa).toBeNull();
    expect(toBody(ready({ shippingFee: '0' })).shippingFeePaisa).toBe(0);
    expect(takaField('-5')).toBeNull();
  });

  it('names the source only for orders typed in by hand', () => {
    expect(manualSource({ source: 'whatsapp', medium: 'manual' })).toBe('WhatsApp');
    expect(manualSource({ source: 'facebook', medium: 'cpc' })).toBeNull();
    expect(manualSource(null)).toBeNull();
  });
});
