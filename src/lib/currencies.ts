import { CurrencyDef } from '../types';

export const FALLBACK_CURRENCIES: CurrencyDef[] = [
  { code: 'USD', name: 'US Dollar', symbol: '$', rate: 1, decimals: 2, countries: ['US'] },
  { code: 'GBP', name: 'British Pound', symbol: '£', rate: 0.79, decimals: 2, countries: ['GB'] },
  { code: 'EUR', name: 'Euro', symbol: '€', rate: 0.92, decimals: 2, countries: ['FR', 'DE', 'ES', 'IT'] },
  { code: 'NGN', name: 'Nigerian Naira', symbol: '₦', rate: 1610, decimals: 0, countries: ['NG'] },
  { code: 'GHS', name: 'Ghanaian Cedi', symbol: 'GH₵', rate: 15.6, decimals: 2, countries: ['GH'] },
  { code: 'SLE', name: 'Sierra Leonean Leone', symbol: 'Le', rate: 22.7, decimals: 2, countries: ['SL'] },
];

/** Convert a USD amount into a display currency using the configured rate. */
export function convertFromUsd(amountUsd: number, currency: CurrencyDef | undefined): number {
  if (!currency) return amountUsd;
  return amountUsd * currency.rate;
}

export function formatMoney(
  amountUsd: number,
  currency?: CurrencyDef | null,
  options: { compact?: boolean } = {},
): string {
  const cur = currency ?? FALLBACK_CURRENCIES[0];
  const value = convertFromUsd(amountUsd, cur);
  const decimals = options.compact ? 0 : cur.decimals;

  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: cur.code,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(value);
  } catch {
    // Unknown currency code (e.g. SLE in older ICU builds) — format manually.
    const formatted = value.toLocaleString(undefined, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    return cur.code === 'USD' ? `$${formatted}` : `${cur.symbol} ${formatted} (${cur.code})`;
  }
}

/** Estimate a provider fee (illustrative — replaced by live gateway data). */
export function estimatePaymentFee(amountUsd: number, provider: string): number {
  const rates: Record<string, number> = {
    paystack: 0.015,
    flutterwave: 0.014,
    stripe: 0.029,
    paypal: 0.034,
    manual: 0,
  };
  const rate = rates[provider] ?? 0.02;
  const fixed = provider === 'stripe' || provider === 'paypal' ? 0.3 : 0;
  return Math.round((amountUsd * rate + fixed) * 100) / 100;
}
