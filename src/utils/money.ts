const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 0 });
const inrExact = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Amounts travel as integer paise; people read rupees. */
export const formatINR = (paise: number, exact = false) => (exact ? inrExact : inr).format(paise / 100);

/** "1,234.50" or "1234.5" → 123450. Returns null for anything that is not a valid amount. */
export function rupeesToPaise(input: string): number | null {
  const s = input.replace(/[,\s₹]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [whole, frac = ''] = s.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

export const paiseToRupeesInput = (paise: number) => (paise / 100).toFixed(2).replace(/\.00$/, '');
