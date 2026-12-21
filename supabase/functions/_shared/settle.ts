// Shared settlement logic used by BOTH verify-payment (buyer-driven) and
// payment-webhook (provider-driven).
//
// This module must stay free of `Deno.serve` and other entrypoint side
// effects: importing an entrypoint from another edge function registers a
// second request handler, and on a fresh instance the wrong one can answer —
// we saw payment-webhook returning verify-payment's 401 "Unauthorized".

import { verifyPayment } from './providers.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

export const ADMIN = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false } },
);

/** USD -> checkout-currency multiplier from settings.currencies (1 when unknown/USD). */
export async function currencyRate(currency: string | null | undefined): Promise<number> {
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

/**
 * Confirms the money with the provider, then marks the order paid.
 * Never trusts the caller: the amount is re-queried and compared, and the
 * order is settled through the `verify_order_payment` SQL function.
 */
export async function settleOrder(
  orderId: string,
  provider: string,
  reference: string,
  raw: Record<string, unknown>,
) {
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
