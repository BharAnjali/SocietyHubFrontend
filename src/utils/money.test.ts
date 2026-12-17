import { describe, expect, it } from 'vitest';
import { formatINR, rupeesToPaise } from './money';

describe('money', () => {
  it('parses rupees exactly, without floating-point drift', () => {
    expect(rupeesToPaise('0.1')).toBe(10);
    expect(rupeesToPaise('1,234.50')).toBe(123_450);
    expect(rupeesToPaise('₹ 3500')).toBe(350_000);
    expect(rupeesToPaise('19.99')).toBe(1_999);
    expect(rupeesToPaise('1.005')).toBeNull();
    expect(rupeesToPaise('-5')).toBeNull();
    expect(rupeesToPaise('abc')).toBeNull();
  });
  it('formats in Indian grouping', () => {
    expect(formatINR(12_345_600)).toBe('₹1,23,456');
    expect(formatINR(150, true)).toBe('₹1.50');
  });
});
