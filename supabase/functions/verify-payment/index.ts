// POST /functions/v1/verify-payment
// Asks the provider (server-to-server) whether the money actually arrived,
// then settles the order through the `verify_order_payment` SQL function.
// Client claims are ignored — only the provider's response counts.

import { corsHeaders, json } from '../_shared/payments.ts';
import { isProvider, verifyPayment } from '../_shared/providers.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const ADMIN = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false } },
);

/** USD -> checkout-currency multiplier from settings.currencies (1 when unknown/USD). */
async function currencyRate(currency: string | null | undefined): Promise<number> {
  const code = (currency ?? 'USD').toUpperCase();
  if (code === 'USD') return 1;
  try {
    const { data } = await ADMIN.from('settings').select('value').eq('key', 'currencies').single();
    const list = (data?.value ?? []) as Array<{ code: string; rate: number }>;
    const rate = Number(list.find((c) => c.code === code)?.rate);
    return Number.isFinite(rate) && rate > 0 ? rate : 1;
  } catch {
    return 1;
  }
}

export async function settleOrder(orderId: string, provider: string, reference: string, raw: Record<string, unknown>) {
  const { data: order } = await ADMIN
    .from('orders')
    .select('id, total_usd, currency, status')
    .eq('id', orderId)
    .single();

  if (!order) return { ok: false, error: 'Order not found' };
  if (['paid', 'in_delivery', 'delivered', 'completed'].includes(order.status)) {
    return { ok: true, status: order.status, alreadySettled: true };
  }

  const check = await verifyPayment(provider as 'paystack', {
    providerReference: reference,
    expectedAmountUsd: Number(order.total_usd),
    currencyRate: await currencyRate(order.currency),
  });

  if (!check.verified) return { ok: false, error: 'Payment not confirmed by provider' };

  // The provider must report the same amount the platform charged.
  if (typeof check.amount === 'number' && Math.abs(check.amount - Number(order.total_usd)) > 0.01) {
    return { ok: false, error: 'Payment amount mismatch' };
  }

  const { data, error } = await ADMIN.rpc('verify_order_payment', {
    p_order_id: orderId,
    p_provider: provider,
    p_provider_reference: reference,
    p_amount_usd: Number(order.total_usd),
    p_method: check.method ?? null,
    p_raw: { ...raw, provider_amount: check.amount, provider_currency: check.currency },
  });

  if (error) return { ok: false, error: error.message };
  return { ok: Boolean(data), status: 'paid' };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization') ?? '';
    const token = authHeader.replace('Bearer ', '');
    const { data: userData, error: userError } = await ADMIN.auth.getUser(token);
    if (userError || !userData?.user) return json({ error: 'Unauthorized' }, 401);

    const body = await req.json();
    const orderId: string | undefined = body?.order_id;
    const provider: string | undefined = body?.provider;
    const reference: string | undefined = body?.provider_reference;

    if (!orderId || !provider || !reference) {
      return json({ error: 'order_id, provider and provider_reference are required' }, 400);
    }
    if (!isProvider(provider)) return json({ error: 'Unsupported provider' }, 400);

    const { data: order } = await ADMIN.from('orders').select('buyer_id, status').eq('id', orderId).single();
    if (!order) return json({ error: 'Order not found' }, 404);
    if (order.buyer_id !== userData.user.id) return json({ error: 'Not your order' }, 403);

    const result = await settleOrder(orderId, provider, reference, { verified_via: 'verify-payment' });
    if (!result.ok) return json({ error: result.error ?? 'Verification failed' }, 400);

    return json({ ok: true, status: result.status });
  } catch (err) {
    console.error('verify-payment error', err);
    return json({ error: err instanceof Error ? err.message : 'Verification failed' }, 500);
  }
});
