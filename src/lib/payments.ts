import { PaymentProviderDef } from '../types';

/** Eligibility check: a provider is offered only when the administrator enabled it
 *  and the buyer's country + checkout currency are supported. */
export function availableProviders(
  providers: PaymentProviderDef[],
  country: string | null | undefined,
  currency: string,
): PaymentProviderDef[] {
  const cc = (country ?? '').toUpperCase();
  return providers.filter((p) => {
    if (!p.enabled) return false;
    const countryOk = !cc || !p.countries.length || p.countries.includes(cc);
    const currencyOk = !p.currencies.length || p.currencies.includes(currency);
    return countryOk && currencyOk;
  });
}

export function providersForCountry(
  providers: PaymentProviderDef[],
  country: string | null | undefined,
): PaymentProviderDef[] {
  return availableProviders(providers, country, '');
}

export const PROVIDER_ICONS: Record<string, string> = {
  paystack: '🟢',
  flutterwave: '🟣',
  stripe: '💳',
  paypal: '🅿️',
  monime: '🧡',
};

export const PROVIDER_LABELS: Record<string, string> = {
  paystack: 'Paystack',
  flutterwave: 'Flutterwave',
  stripe: 'Stripe',
  paypal: 'PayPal',
  monime: 'Monime',
};

export const WITHDRAWAL_METHODS = [
  { id: 'bank', label: 'Bank transfer' },
  { id: 'mobile_money', label: 'Mobile money' },
  { id: 'paypal', label: 'PayPal' },
  { id: 'paystack', label: 'Paystack transfer' },
] as const;

/** Used when Supabase is not connected yet (demo mode) so checkout still works. */
export const FALLBACK_PROVIDERS: PaymentProviderDef[] = [
  {
    id: 'monime',
    name: 'Monime',
    kind: 'gateway',
    enabled: true,
    test_mode: true,
    countries: ['SL'],
    currencies: ['SLE', 'USD'],
    methods: ['mobile_money', 'card', 'bank_transfer', 'ussd', 'wallet'],
    note: "Sierra Leone's gateway — Orange Money, Afrimoney, cards, banks & wallets.",
  },
  {
    id: 'paystack',
    name: 'Paystack',
    kind: 'gateway',
    enabled: true,
    test_mode: true,
    countries: ['NG', 'GH', 'ZA', 'KE', 'CI', 'UG', 'ZM', 'RW', 'SN', 'TZ', 'SL', 'GM', 'LR'],
    currencies: ['NGN', 'GHS', 'ZAR', 'KES', 'XOF', 'USD', 'SLE'],
    methods: ['card', 'mobile_money', 'bank_transfer', 'ussd'],
    note: 'Popular across Africa. Mobile money + cards + bank transfer.',
  },
  {
    id: 'flutterwave',
    name: 'Flutterwave',
    kind: 'gateway',
    enabled: true,
    test_mode: true,
    countries: ['NG', 'GH', 'KE', 'UG', 'TZ', 'ZM', 'RW', 'CI', 'SN', 'SL', 'GM', 'LR', 'MW', 'BW', 'ZA'],
    currencies: ['NGN', 'GHS', 'KES', 'UGX', 'TZS', 'ZMW', 'RWF', 'XOF', 'USD', 'SLE', 'ZAR'],
    methods: ['card', 'mobile_money', 'bank_transfer', 'ussd'],
    note: 'Broad African coverage including Sierra Leone.',
  },
  {
    id: 'stripe',
    name: 'Stripe',
    kind: 'gateway',
    enabled: true,
    test_mode: true,
    countries: [
      'US', 'GB', 'CA', 'AU', 'IE', 'FR', 'DE', 'ES', 'IT', 'NL', 'SE', 'PL', 'DK', 'FI', 'NO',
      'CH', 'BE', 'AT', 'PT', 'SG', 'JP', 'NZ', 'MX', 'BR', 'PH', 'IN', 'AE', 'SA', 'ZA', 'GH',
      'NG', 'KE', 'SL',
    ],
    currencies: ['USD', 'GBP', 'EUR', 'CAD', 'AUD', 'CHF', 'SEK', 'DKK', 'NOK', 'PLN', 'SGD', 'JPY', 'NZD', 'BRL'],
    methods: ['card'],
    note: 'International bank cards worldwide.',
  },
  {
    id: 'paypal',
    name: 'PayPal',
    kind: 'gateway',
    enabled: true,
    test_mode: true,
    countries: [
      'US', 'GB', 'CA', 'AU', 'FR', 'DE', 'ES', 'IT', 'NL', 'SE', 'BE', 'AT', 'PT', 'IE', 'DK',
      'FI', 'NO', 'CH', 'PL', 'SG', 'MX', 'BR', 'GH', 'KE', 'NG', 'ZA', 'PH', 'IN',
    ],
    currencies: ['USD', 'GBP', 'EUR', 'CAD', 'AUD', 'CHF', 'SEK', 'PLN', 'BRL', 'MXN'],
    methods: ['wallet', 'card'],
    note: 'Global wallet payments.',
  },
];
