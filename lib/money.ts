/** Money is stored as whole paise, so there are no floating-point rounding errors. */
const whole = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const exact = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const rupees = (paise: number) => whole.format(paise / 100);
export const ledger = (paise: number) => exact.format(paise / 100);

export const MAX_PAISE = 1_000_000_000; // ₹1 crore

export function parseRupees(input: string): number | null {
  const s = input.replace(/[₹,\s]/g, '');
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(s)) return null;
  const [r, p = ''] = s.split('.');
  const paise = Number(r) * 100 + Number(p.padEnd(2, '0'));
  return paise > 0 && paise <= MAX_PAISE ? paise : null;
}
