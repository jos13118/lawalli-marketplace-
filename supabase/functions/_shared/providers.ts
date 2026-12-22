// Provider adapters: Paystack, Flutterwave, Stripe, PayPal, Monime.
// Every adapter returns a redirect URL for the buyer and, on verification,
// the authoritative amount/currency reported by the provider itself.

import { ProviderResult, ProviderVerification, fromMinorUnits, requireSecret, toMinorUnits } from './payments.ts';

export type CreateArgs = {
  reference: string;
  amountUsd: number;
  currency: string;
  /** USD -> `currency` multiplier from settings.currencies (1 for USD). */
  currencyRate?: number;
  email: string;
  callbackUrl: string;
  description: string;
  /** A payment code this order already holds, so a repeat click reuses the
   *  still-live code instead of minting (or worse, re-reading) a dead one. */
  existingReference?: string;
};

export type VerifyArgs = {
  providerReference: string;
  expectedAmountUsd: number;
  /** Same rate used at create time, so we can convert the provider's answer back to USD. */
  currencyRate?: number;
};

// ---------------------------------------------------------------------------
// Paystack  (https://paystack.com/docs/api)
// ---------------------------------------------------------------------------
async function paystackCreate(a: CreateArgs): Promise<ProviderResult> {
  const key = requireSecret('PAYSTACK_SECRET_KEY');
  const currency = a.currency === 'USD' ? 'USD' : a.currency;
  const res = await fetch('https://api.paystack.co/transaction/initialize', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: a.email,
      amount: toMinorUnits(a.amountUsd, currency),
      currency,
      reference: a.reference,
      callback_url: a.callbackUrl,
      metadata: { order_reference: a.reference, description: a.description },
    }),
  });
  const data = await res.json();
  if (!data?.status) throw new Error(data?.message ?? 'Paystack initialization failed');
  return {
    providerReference: data.data.reference as string,
    redirectUrl: data.data.authorization_url as string,
    raw: data,
  };
}

async function paystackVerify(a: VerifyArgs): Promise<ProviderVerification> {
  const key = requireSecret('PAYSTACK_SECRET_KEY');
  const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(a.providerReference)}`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  const data = await res.json();
  const tx = data?.data;
  const ok = data?.status === true && tx?.status === 'success';
  return {
    verified: ok,
    amount: tx ? tx.amount / 100 : undefined,
    currency: tx?.currency,
    method: tx?.channel,
    raw: data,
  };
}

// ---------------------------------------------------------------------------
// Flutterwave  (https://developer.flutterwave.com)
// ---------------------------------------------------------------------------
async function flutterwaveCreate(a: CreateArgs): Promise<ProviderResult> {
  const key = requireSecret('FLUTTERWAVE_SECRET_KEY');
  const res = await fetch('https://api.flutterwave.com/v3/payments', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tx_ref: a.reference,
      amount: a.amountUsd,
      currency: a.currency === 'SLE' ? 'SLE' : a.currency,
      customer: { email: a.email },
      redirect_url: a.callbackUrl,
      meta: { order_reference: a.reference },
      customizations: { title: 'SALONE GAMING MARKETPLACE', description: a.description },
    }),
  });
  const data = await res.json();
  if (data?.status !== 'success') throw new Error(data?.message ?? 'Flutterwave initialization failed');
  return {
    providerReference: data.data.tx_ref as string,
    redirectUrl: data.data.link as string,
    raw: data,
  };
}

async function flutterwaveVerify(a: VerifyArgs): Promise<ProviderVerification> {
  const key = requireSecret('FLUTTERWAVE_SECRET_KEY');
  const res = await fetch(
    `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(a.providerReference)}`,
    { headers: { Authorization: `Bearer ${key}` } },
  );
  const data = await res.json();
  const tx = data?.data;
  const ok = data?.status === 'success' && tx?.status === 'successful';
  return {
    verified: ok,
    amount: tx?.amount,
    currency: tx?.currency,
    method: tx?.payment_type,
    raw: data,
  };
}

// ---------------------------------------------------------------------------
// Stripe Checkout Sessions  (https://stripe.com/docs/api)
// ---------------------------------------------------------------------------
async function stripeCreate(a: CreateArgs): Promise<ProviderResult> {
  const key = requireSecret('STRIPE_SECRET_KEY');
  const body = new URLSearchParams({
    mode: 'payment',
    success_url: `${a.callbackUrl}?status=success&reference=${a.reference}`,
    cancel_url: `${a.callbackUrl}?status=cancelled&reference=${a.reference}`,
    customer_email: a.email,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': a.currency.toLowerCase(),
    'line_items[0][price_data][unit_amount]': String(toMinorUnits(a.amountUsd, a.currency)),
    'line_items[0][price_data][product_data][name]': a.description,
    metadata: JSON.stringify({ order_reference: a.reference }),
  });
  const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });
  const data = await res.json();
  if (data?.error) throw new Error(data.error.message);
  return { providerReference: data.id as string, redirectUrl: data.url as string, raw: data };
}

async function stripeVerify(a: VerifyArgs): Promise<ProviderVerification> {
  const key = requireSecret('STRIPE_SECRET_KEY');
  const res = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(a.providerReference)}`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  const data = await res.json();
  if (data?.error) return { verified: false, raw: data };
  const amount = data.amount_total ? data.amount_total / 100 : undefined;
  return {
    verified: data.payment_status === 'paid',
    amount,
    currency: data.currency?.toUpperCase(),
    method: 'card',
    raw: data,
  };
}

// ---------------------------------------------------------------------------
// PayPal Orders API  (https://developer.paypal.com)
// ---------------------------------------------------------------------------
async function paypalToken(): Promise<string> {
  const clientId = requireSecret('PAYPAL_CLIENT_ID');
  const secret = requireSecret('PAYPAL_CLIENT_SECRET');
  const base = Deno.env.get('PAYPAL_MODE') === 'live'
    ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';
  const res = await fetch(`${base}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${btoa(`${clientId}:${secret}`)}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  const data = await res.json();
  if (!data.access_token) throw new Error('PayPal authentication failed');
  return data.access_token;
}

async function paypalCreate(a: CreateArgs): Promise<ProviderResult> {
  const token = await paypalToken();
  const base = Deno.env.get('PAYPAL_MODE') === 'live'
    ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';
  const res = await fetch(`${base}/v2/checkout/orders`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      intent: 'CAPTURE',
      purchase_units: [
        {
          reference_id: a.reference,
          amount: { currency_code: a.currency, value: a.amountUsd.toFixed(2) },
          description: a.description,
        },
      ],
      application_context: { brand_name: 'SALONE GAMING MARKETPLACE', return_url: a.callbackUrl, cancel_url: a.callbackUrl },
    }),
  });
  const data = await res.json();
  if (data?.statusCode >= 400) throw new Error(JSON.stringify(data?.details ?? data));
  const approve = (data.links ?? []).find((l: { rel: string }) => l.rel === 'approve');
  return { providerReference: data.id as string, redirectUrl: approve?.href ?? '', raw: data };
}

async function paypalVerify(a: VerifyArgs): Promise<ProviderVerification> {
  const token = await paypalToken();
  const base = Deno.env.get('PAYPAL_MODE') === 'live'
    ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';
  const res = await fetch(`${base}/v2/checkout/orders/${encodeURIComponent(a.providerReference)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  const unit = data?.purchase_units?.[0];
  const ok = data?.status === 'COMPLETED';
  return {
    verified: ok,
    amount: unit?.amount?.value ? Number(unit.amount.value) : undefined,
    currency: unit?.amount?.currency_code,
    method: 'wallet',
    raw: data,
  };
}

// ---------------------------------------------------------------------------
// Monime  (https://docs.monime.io) — Sierra Leone gateway (Orange Money,
// Afrimoney, cards, banks, wallets).
//
// Monime's hosted checkout sessions are NOT available in their test
// environment (every /v1/checkout-sessions call returns
// "Test mode is not supported for this endpoint"), but /v1/payment-codes
// works in both. So we create a one-time payment code and hand the buyer the
// USSD string to dial. Settlement still happens server-to-server by re-reading
// the code status — the client is never trusted.
// ---------------------------------------------------------------------------
const MONIME_API = 'https://api.monime.io';
const MONIME_VERSION = 'caph.2025-08-23';

function monimeHeaders(idempotencyKey?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${requireSecret('MONIME_ACCESS_TOKEN')}`,
    'Monime-Space-Id': requireSecret('MONIME_SPACE_ID'),
    'Monime-Version': MONIME_VERSION,
    'Content-Type': 'application/json',
  };
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  return headers;
}

function monimeError(data: Record<string, unknown> | null, status: number): string {
  // Monime's error envelope: { success:false, error:{ code, reason, message, details } }
  const err = data?.error as Record<string, unknown> | undefined;
  if (err && typeof err.message === 'string' && err.message) {
    const reason = typeof err.reason === 'string' && err.reason ? ` [${err.reason}]` : '';
    const details = Array.isArray(err.details) && err.details.length
      ? ` — ${err.details.map((d) => (typeof d === 'string' ? d : JSON.stringify(d))).join(', ')}`
      : '';
    return `Monime: ${err.message}${reason}${details} (${status})`;
  }
  const messages = data?.messages;
  const first = Array.isArray(messages) && messages.length ? messages[0] : null;
  if (typeof first === 'string') return first;
  if (first && typeof first === 'object') {
    const msg = (first as Record<string, unknown>).message ?? (first as Record<string, unknown>).title;
    if (typeof msg === 'string') return msg;
  }
  if (typeof data?.message === 'string') return data.message;
  if (data && Object.keys(data).length) {
    return `Monime request failed (${status}): ${JSON.stringify(data).slice(0, 300)}`;
  }
  return `Monime request failed (${status})`;
}

/** Reads one payment code straight from Monime. Null when it no longer exists. */
async function getMonimePaymentCode(providerReference: string): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(`${MONIME_API}/v1/payment-codes/${encodeURIComponent(providerReference)}`, {
      headers: monimeHeaders(),
    });
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    const code = data?.result as Record<string, unknown> | undefined;
    return res.ok && data?.success === true && code ? code : null;
  } catch {
    return null;
  }
}

/** Still dialable: pending, has a USSD string, and has not passed its expiry. */
function isLivePaymentCode(code: Record<string, unknown>): boolean {
  if (code.status !== 'pending') return false;
  if (typeof code.ussdCode !== 'string' || !code.ussdCode) return false;
  const exp = typeof code.expireTime === 'string' ? Date.parse(code.expireTime) : NaN;
  return !Number.isFinite(exp) || exp > Date.now();
}

async function monimeCreate(a: CreateArgs): Promise<ProviderResult> {
  // A buyer who clicks "Pay" twice — or comes back after the code expired —
  // must never be handed a dead code. Reuse it while Monime still reports it
  // pending; only mint a replacement when it is genuinely gone.
  if (a.existingReference) {
    const existing = await getMonimePaymentCode(a.existingReference);
    if (existing && isLivePaymentCode(existing)) {
      return {
        providerReference: existing.id as string,
        redirectUrl: '',
        ussdCode: existing.ussdCode as string,
        expiresAt: typeof existing.expireTime === 'string' ? existing.expireTime : undefined,
        raw: { result: existing, reused: true },
      };
    }
  }

  const res = await fetch(`${MONIME_API}/v1/payment-codes`, {
    method: 'POST',
    // Monime replays the original response for a repeated Idempotency-Key —
    // including a code that has since expired. Key each attempt so a
    // replacement is genuinely new.
    headers: monimeHeaders(`${a.reference}-${Date.now()}`),
    body: JSON.stringify({
      // `name` is capped at 64 characters by Monime.
      name: `Salone order ${a.reference}`.slice(0, 64),
      mode: 'one_time',
      amount: {
        currency: a.currency,
        // Prices are stored in USD; convert to the checkout currency so the
        // buyer is charged what the page showed (e.g. $20 -> Le 454 at 22.7).
        value: toMinorUnits(a.amountUsd * (a.currencyRate ?? 1), a.currency),
      },
      // Give the buyer an hour to dial the code before it expires.
      duration: '1h',
      reference: a.reference.slice(0, 64),
      metadata: { order_reference: a.reference },
    }),
  });
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  const code = data?.result as Record<string, unknown> | undefined;
  const ussd = typeof code?.ussdCode === 'string' ? code.ussdCode : '';
  if (!res.ok || data?.success !== true || !code?.id || !ussd) {
    throw new Error(monimeError(data, res.status));
  }
  return {
    providerReference: code.id as string,
    // Payment codes have no hosted page — create-payment builds the on-site
    // URL that shows the buyer the USSD string to dial.
    redirectUrl: '',
    ussdCode: ussd,
    expiresAt: typeof code.expireTime === 'string' ? code.expireTime : undefined,
    raw: data as Record<string, unknown>,
  };
}

async function monimeVerify(a: VerifyArgs): Promise<ProviderVerification> {
  const res = await fetch(`${MONIME_API}/v1/payment-codes/${encodeURIComponent(a.providerReference)}`, {
    headers: monimeHeaders(),
  });
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  const code = data?.result as Record<string, unknown> | undefined;
  const amount = code?.amount as Record<string, unknown> | undefined;
  const minor = typeof amount?.value === 'number' ? amount.value : undefined;
  const currency = typeof amount?.currency === 'string' ? amount.currency : undefined;
  const status = typeof code?.status === 'string' ? code.status : '';

  return {
    // Monime only reports `completed` once the money has actually landed.
    verified: res.ok && data?.success === true && status === 'completed',
    // Convert the provider's local amount back to USD so it can be compared
    // against orders.total_usd with the same rate used at create time.
    amount:
      minor !== undefined && currency
        ? fromMinorUnits(minor, currency) / (a.currencyRate ?? 1)
        : undefined,
    currency,
    method: 'ussd',
    raw: (data ?? {}) as Record<string, unknown>,
  };
}

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------
export const PROVIDERS = ['paystack', 'flutterwave', 'stripe', 'paypal', 'monime'] as const;
export type ProviderId = (typeof PROVIDERS)[number];

export function isProvider(value: string): value is ProviderId {
  return (PROVIDERS as readonly string[]).includes(value);
}

export function createPayment(provider: ProviderId, args: CreateArgs): Promise<ProviderResult> {
  switch (provider) {
    case 'paystack': return paystackCreate(args);
    case 'flutterwave': return flutterwaveCreate(args);
    case 'stripe': return stripeCreate(args);
    case 'paypal': return paypalCreate(args);
    case 'monime': return monimeCreate(args);
  }
}

export function verifyPayment(provider: ProviderId, args: VerifyArgs): Promise<ProviderVerification> {
  switch (provider) {
    case 'paystack': return paystackVerify(args);
    case 'flutterwave': return flutterwaveVerify(args);
    case 'stripe': return stripeVerify(args);
    case 'paypal': return paypalVerify(args);
    case 'monime': return monimeVerify(args);
  }
}

// ---------------------------------------------------------------------------
// Readiness — which gateways can actually take money right now.
//
// A gateway switched on in `settings.payment_providers` but without its API
// key would otherwise detonate mid-checkout with a bare 500. create-payment and
// the storefront both ask this first. Only whether a secret exists is exposed —
// never the secret itself.
// ---------------------------------------------------------------------------
const PROVIDER_SECRETS: Record<ProviderId, readonly string[]> = {
  paystack: ['PAYSTACK_SECRET_KEY'],
  flutterwave: ['FLUTTERWAVE_SECRET_KEY'],
  stripe: ['STRIPE_SECRET_KEY'],
  paypal: ['PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET'],
  monime: ['MONIME_ACCESS_TOKEN', 'MONIME_SPACE_ID'],
};

export function missingProviderSecrets(provider: string): string[] {
  const names = PROVIDER_SECRETS[provider as ProviderId];
  return names ? names.filter((name) => !Deno.env.get(name)) : [];
}

export function providerConfigured(provider: string): boolean {
  return missingProviderSecrets(provider).length === 0;
}

/** Gateways that are both switched on by the admin and fully keyed. */
export function usableProviders(configuredIds: readonly string[]): string[] {
  return PROVIDERS.filter((id) => configuredIds.includes(id) && providerConfigured(id));
}
