import { describe, expect, it } from 'vitest';
import { splitDescription } from './product-description';

describe('splitDescription', () => {
  it('separates the intro from the details', () => {
    expect(splitDescription('Soft petals.\n\n- Size: 24 cm tall\n- Plants not included')).toEqual({
      intro: 'Soft petals.',
      details: [
        { label: 'Size', value: '24 cm tall' },
        { label: null, value: 'Plants not included' },
      ],
    });
  });

  it('reads Bangla labels and Windows line endings', () => {
    expect(splitDescription('নরম আলো।\r\n- মাপ: ২৪ সেমি').details).toEqual([
      { label: 'মাপ', value: '২৪ সেমি' },
    ]);
  });

  it('keeps a plain description whole, dashes and colons included', () => {
    const text = 'Three cups: tall, short - and wide.';
    expect(splitDescription(text)).toEqual({ intro: text, details: [] });
  });
});
