const nokFormatter = new Intl.NumberFormat('nb-NO', {
  style: 'currency',
  currency: 'NOK',
  maximumFractionDigits: 0,
});

const nokFormatterDec = new Intl.NumberFormat('nb-NO', {
  style: 'currency',
  currency: 'NOK',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatNOK(value?: number | null, decimals = false): string {
  if (value === undefined || value === null || Number.isNaN(value)) return '–';
  return (decimals ? nokFormatterDec : nokFormatter).format(value);
}

export function formatDate(iso?: string): string {
  if (!iso) return '–';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '–';
  return d.toLocaleDateString('nb-NO', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('nb-NO').format(value);
}