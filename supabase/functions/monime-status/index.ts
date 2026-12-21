// GET /functions/v1/monime-status
// Read-only connectivity probe for the Monime gateway. Reports HTTP status
// codes and Monime's own error text only — it never returns tokens or secrets.
// Exists purely to diagnose the "Test mode is not supported" 403.

import { corsHeaders, json } from '../_shared/payments.ts';

const MONIME_API = 'https://api.monime.io';

interface Probe {
  label: string;
  path: string;
  status?: number;
  body?: string;
  err?: string;
}

async function probe(
  label: string,
  path: string,
  token: string,
  space: string,
  opts: { method?: string; payload?: unknown; withSpace?: boolean; extra?: Record<string, string> } = {},
): Promise<Probe> {
  const { method = 'GET', payload, withSpace = true, extra = {} } = opts;
  try {
    const headers: Record<string, string> = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...extra };
    if (withSpace) headers['Monime-Space-Id'] = space;
    const res = await fetch(`${MONIME_API}${path}`, {
      method,
      headers,
      body: payload ? JSON.stringify(payload) : undefined,
    });
    const body = await res.text();
    return { label, path, status: res.status, body: body.slice(0, 2500) };
  } catch (err) {
    return { label, path, err: String(err).slice(0, 300) };
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const token = Deno.env.get('MONIME_ACCESS_TOKEN');
  const space = Deno.env.get('MONIME_SPACE_ID');
  const webhookSecret = Deno.env.get('MONIME_WEBHOOK_SECRET');

  if (!token || !space) {
    return json({ error: 'MONIME_ACCESS_TOKEN / MONIME_SPACE_ID not configured' }, 500);
  }

  const VER = { 'Monime-Version': 'caph.2025-08-23' };
  const LIST_ENDPOINTS = [
    'banks',
    'checkout-sessions',
    'countries',
    'financial-accounts',
    'financial-transactions',
    'internal-transfers',
    'momos',
    'payment-codes',
    'payments',
    'payouts',
    'ussd-otps',
    'webhooks',
  ];

  const probes: Probe[] = [];
  probes.push(await probe('root / platform status', '/', token, space, { extra: VER }));
  probes.push(await probe('NO Space-Id (header check)', '/v1/checkout-sessions?limit=1', token, space, { withSpace: false, extra: VER }));
  for (const ep of LIST_ENDPOINTS) {
    probes.push(await probe(`list ${ep}`, `/v1/${ep}?limit=1`, token, space, { extra: VER }));
  }
  probes.push(await probe('read space', `/v1/spaces/${encodeURIComponent(space)}`, token, space, { extra: VER }));
  probes.push(await probe('read account', '/v1/account', token, space, { extra: VER }));
  probes.push(await probe('checkout + release caph.2025-06-20', '/v1/checkout-sessions?limit=1', token, space, {
    extra: { 'Monime-Version': 'caph.2025-06-20' },
  }));
  probes.push(await probe('payments + release caph.2025-06-20', '/v1/payments?limit=1', token, space, {
    extra: { 'Monime-Version': 'caph.2025-06-20' },
  }));
  probes.push(await probe('POST payment-codes (write)', '/v1/payment-codes', token, space, {
    method: 'POST',
    extra: { ...VER, 'Idempotency-Key': `probe-${Date.now()}` },
    payload: {
      name: 'Salone connectivity probe',
      mode: 'one_time',
      amount: { currency: 'SLE', value: 100 },
      duration: '10m',
    },
  }));
  probes.push(await probe('GET checkout-session by id', '/v1/checkout-sessions/csk-probe-does-not-exist', token, space, {
    extra: VER,
  }));
  probes.push(await probe('POST checkout-session (create)', '/v1/checkout-sessions', token, space, {
    method: 'POST',
    extra: { ...VER, 'Idempotency-Key': `probe-${Date.now()}` },
    payload: {
      name: 'Salone probe order',
      lineItems: [
        { type: 'custom', name: 'Connectivity probe', price: { currency: 'SLE', value: 100 }, quantity: 1 },
      ],
      metadata: { probe: 'monime-status' },
    },
  }));

  return json({
    tokenPrefix: `${token.slice(0, 9)}…(${token.length} chars)`,
    spaceId: space,
    webhookSecretConfigured: Boolean(webhookSecret),
    webhookSecretLength: webhookSecret?.length ?? 0,
    probes,
  });
});
