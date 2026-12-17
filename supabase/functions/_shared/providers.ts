// Provider adapters: Paystack, Flutterwave, Stripe, PayPal, Monime.
// Every adapter returns a redirect URL for the buyer and, on verification,
// the authoritative amount/currency reported by the provider itself.

import { ProviderResult, ProviderVerification, requireSecret, toMinorUnits } from './payments.ts';

export type CreateArgs = {
  reference: string;
  amountUsd: number;
  currency: string;
  email: string;
  callbackUrl: string;
  description: string;
};

export type VerifyArgs = {
  providerReference: string;
  expectedAmountUsd: number;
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
      customizations: { title: 'LAWALLI GAMING ACCOUNT SALES', description: a.description },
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
      application_context: { brand_name: 'LAWALLI GAMING ACCOUNT SALES', return_url: a.callbackUrl, cancel_url: a.callbackUrl },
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
// Afrimoney, cards, banks, wallets). Creates a Monime-hosted checkout session
// and confirms it server-to-server by re-reading the session status.
// ---------------------------------------------------------------------------
const MONIME_API = 'https://api.monime.io';

function monimeHeaders(idempotencyKey?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${requireSecret('MONIME_ACCESS_TOKEN')}`,
    'Monime-Space-Id': requireSecret('MONIME_SPACE_ID'),
    'Content-Type': 'application/json',
  };
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  return headers;
}

function monimeError(data: Record<string, unknown> | null, status: number): string {
  const messages = data?.messages;
  const first = Array.isArray(messages) && messages.length ? messages[0] : null;
  if (typeof first === 'string') return first;
  if (first && typeof first === 'object') {
    const msg = (first as Record<string, unknown>).message ?? (first as Record<string, unknown>).title;
    if (typeof msg === 'string') return msg;
  }
  if (typeof data?.message === 'string') return data.message;
  return `Monime request failed (${status})`;
}

async function monimeCreate(a: CreateArgs): Promise<ProviderResult> {
  const res = await fetch(`${MONIME_API}/v1/checkout-sessions`, {
    method: 'POST',
    headers: monimeHeaders(a.reference),
    body: JSON.stringify({
      name: `Lawalli order ${a.reference}`.slice(0, 150),
      description: a.description.slice(0, 1000),
      reference: a.reference,
      successUrl: `${a.callbackUrl}&status=success`,
      cancelUrl: `${a.callbackUrl}&status=cancelled`,
      metadata: { order_reference: a.reference },
      lineItems: [
        {
          type: 'custom',
          name: a.description.slice(0, 150),
          quantity: 1,
          price: { currency: a.currency, value: toMinorUnits(a.amountUsd, a.currency) },
        },
      ],
    }),
  });
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  const session = data?.result as Record<string, unknown> | undefined;
  if (!res.ok || data?.success !== true || !session?.id || !session?.redirectUrl) {
    throw new Error(monimeError(data, res.status));
  }
  return {
    providerReference: session.id as string,
    redirectUrl: session.redirectUrl as string,
    raw: data as Record<string, unknown>,
  };
}

async function monimeVerify(a: VerifyArgs): Promise<ProviderVerification> {
  const res = await fetch(`${MONIME_API}/v1/checkout-sessions/${encodeURIComponent(a.providerReference)}`, {
    headers: monimeHeaders(),
  });
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  const session = data?.result as Record<string, unknown> | undefined;
  const lineItems = ((session?.lineItems as Record<string, unknown> | undefined)?.data ?? []) as Array<
    Record<string, unknown>
  >;

  // Sum the session's line-item prices (minor units) to confirm the amount.
  let totalMinor = 0;
  let priced = false;
  let currency: string | undefined;
  for (const item of lineItems) {
    const price = (item?.price ?? item?.unitPrice ?? item?.unit_price) as Record<string, unknown> | undefined;
    const value = price?.value ?? item?.priceValue;
    if (typeof value === 'number') {
      totalMinor += value;
      priced = true;
      if (typeof price?.currency === 'string') currency = price.currency;
    }
  }

  return {
    verified: res.ok && data?.success === true && session?.status === 'completed',
    amount: priced ? totalMinor / 100 : undefined,
    currency,
    method: 'hosted_checkout',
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
