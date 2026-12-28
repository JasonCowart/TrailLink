// Phone numbers riders can add so their group can call them (Me › Account). Kept as digits, with + for other countries.
/** What was typed as a number to keep, or null when it can't be one. */
export function cleanPhone(typed: string): string | null {
  const t = typed.trim(); if (/[a-z]/i.test(t)) return null;
  let d = t.replace(/\D/g, ''); const plus = t.startsWith('+');
  if (!plus && d.length === 11 && d.startsWith('1')) d = d.slice(1);
  if (plus && d.length === 11 && d.startsWith('1')) return d.slice(1);
  if (plus) return d.length >= 8 && d.length <= 15 ? `+${d}` : null;
  return d.length === 10 && /^[2-9]/.test(d) ? d : null; // without a +, a US number with its area code
}
export const showPhone = (p: string) => /^\d{10}$/.test(p) ? `(${p.slice(0, 3)}) ${p.slice(3, 6)}-${p.slice(6)}` : p;
/** The number for a tel: or sms: link. Only ever digits and +, whatever the database sent. */
export const dialPhone = (p: string) => { const d = p.replace(/[^\d+]/g, ''); return /^\d{10}$/.test(d) ? `+1${d}` : d; };
