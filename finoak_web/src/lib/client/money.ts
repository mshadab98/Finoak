/**
 * Paise (string) → "₹1,23,456.78" — Number/float कभी नहीं (Rule 03)।
 * Indian grouping: आखिरी 3 अंक, फिर 2-2।
 */
export function formatMinor(minor: string, currency = 'INR'): string {
  let text = minor.trim();
  let negative = false;
  if (text.startsWith('-')) {
    negative = true;
    text = text.slice(1);
  }
  if (!/^\d+$/.test(text)) {
    return minor;
  }
  text = text.replace(/^0+(?=\d)/, '');
  while (text.length < 3) {
    text = '0' + text;
  }
  const rupees = text.slice(0, -2);
  const paise = text.slice(-2);
  let grouped = rupees;
  if (rupees.length > 3) {
    const last3 = rupees.slice(-3);
    let rest = rupees.slice(0, -3);
    const parts: string[] = [];
    while (rest.length > 2) {
      parts.unshift(rest.slice(-2));
      rest = rest.slice(0, -2);
    }
    if (rest.length > 0) {
      parts.unshift(rest);
    }
    grouped = parts.join(',') + ',' + last3;
  }
  let symbol = currency + ' ';
  if (currency === 'INR') {
    symbol = '₹';
  }
  return (negative ? '−' : '') + symbol + grouped + '.' + paise;
}

/** fee_bps → "2.00%" (string math)। */
export function formatBps(bps: number): string {
  const whole = Math.floor(bps / 100);
  const fraction = String(bps % 100).padStart(2, '0');
  return `${whole}.${fraction}%`;
}
