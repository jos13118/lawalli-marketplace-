// POST /functions/v1/payment-webhook
// Provider -> platform notifications (Paystack, Flutterwave, Stripe, PayPal).
// Signatures are verified before anything is trusted; the final settlement
// still re-queries the provider, so a forged webhook can never mark an order paid.

import { corsHeaders, hmac, json, timingSafeEqual } from '../_shared/payments.ts';
import { settleOrder } from '../verify-payment/index.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const ADMIN = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false } },
);

async function verifySignature(provider: string, rawBody: string, headers: Headers): Promise<boolean> {
  switch (provider) {
    case 'paystack': {
      const secret = Deno.env.get('PAYSTACK_SECRET_KEY');
      if (!secret) return false;
      const signature = headers.get('x-paystack-signature') ?? '';
      const expected = await hmac(secret, rawBody, 'SHA-512');
      return timingSafeEqual(signature, expected);
    }
    case 'flutterwave': {
      const secret = Deno.env.get('FLUTTERWAVE_SECRET_KEY');
      if (!secret) return false;
      return timingSafeEqual(headers.get('verif-hash') ?? '', secret);
    }
    case 'stripe': {
      const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
      if (!secret) return false;
      const header = headers.get('stripe-signature') ?? '';
      const parts = Object.fromEntries(header.split(',').map((p) => p.split('=') as [string, string]));
      if (!parts.t || !parts.v1) return false;
      const expected = await hmac(secret, `${parts.t}.${rawBody}`, 'SHA-256');
      return timingSafeEqual(parts.v1, expected);
    }
    case 'paypal':
      // PayPal webhook authenticity is confirmed by re-querying the order API
      // inside settleOrder(), which is stronger than a shared secret.
      return true;
    default:
      return false;
  }
}

function extractReference(provider: string, payload: Record<string, unknown>): string | null {
  switch (provider) {
    case 'paystack':
      return (payload.data as Record<string, unknown> | undefined)?.reference as string ?? null;
    case 'flutterwave':
      return (payload.data as Record<string, unknown> | undefined)?.tx_ref as string ?? null;
    case 'stripe':
      return ((payload.data?.object as Record<string, unknown> | undefined)?.metadata as Record<string, unknown> | undefined)?.order_reference as string ?? null;
    case 'paypal': {
      const resource = payload.resource as Record<string, unknown> | undefined;
      const customId = resource?.custom_id as string | undefined;
      const purchaseUnits = resource?.purchase_units as Array<Record<string, unknown>> | undefined;
      return customId ?? (purchaseUnits?.[0]?.reference_id as string | undefined) ?? null;
    }
    default:
      return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const provider = (req.headers.get('x-lawalli-provider') ?? new URL(req.url).searchParams.get('provider') ?? '').toLowerCase();
    const rawBody = await req.text();

    if (!provider || !(await verifySignature(provider, rawBody, req.headers))) {
      return json({ error: 'Invalid signature' }, 401);
    }

    const payload = JSON.parse(rawBody || '{}') as Record<string, unknown>;
    const reference = extractReference(provider, payload);
    if (!reference) return json({ received: true, note: 'No order reference in event' }, 200);

    const { data: payment } = await ADMIN
      .from('payments')
      .select('order_id')
      .eq('provider', provider)
      .eq('provider_reference', reference)
      .maybeSingle();

    const orderId = payment?.order_id ?? (payload.data as Record<string, unknown> | undefined)?.order_id as string | undefined;
    if (!orderId) return json({ received: true, note: 'Unknown reference' }, 200);

    const result = await settleOrder(orderId, provider, reference, { verified_via: 'webhook', event: payload.event ?? null });
    return json({ received: true, ...result }, result.ok ? 200 : 400);
  } catch (err) {
    console.error('payment-webhook error', err);
    return json({ error: 'Webhook processing failed' }, 500);
  }
});
