// POST /functions/v1/payment-webhook
// Provider -> platform notifications (Paystack, Flutterwave, Stripe, PayPal, Monime).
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
    case 'monime': {
      // Monime signs `${timestamp}_${rawBody}` with HMAC-SHA256 and sends it as
      // `monime-signature: t=<unix>,v1=<base64>` (docs: webhook HMAC verification).
      const secret = Deno.env.get('MONIME_WEBHOOK_SECRET');
      if (!secret) return false;
      const header = headers.get('monime-signature') ?? '';
      const parts: Record<string, string> = {};
      for (const part of header.split(',')) {
        const eq = part.indexOf('=');
        if (eq > 0) parts[part.slice(0, eq).trim()] = part.slice(eq + 1);
      }
      const t = parts.t;
      const v1 = parts.v1;
      if (!t || !v1 || !/^\d+$/.test(t)) return false;
      const timestamp = Number(t);
      const now = Math.floor(Date.now() / 1000);
      if (now - timestamp > 300 || timestamp - now > 60) return false; // replay window
      const expectedHex = await hmac(secret, `${t}_${rawBody}`, 'SHA-256');
      let receivedHex = '';
      try {
        const decoded = atob(v1);
        for (let i = 0; i < decoded.length; i++) {
          receivedHex += decoded.charCodeAt(i).toString(16).padStart(2, '0');
        }
      } catch {
        return false;
      }
      return receivedHex.length === expectedHex.length && timingSafeEqual(receivedHex, expectedHex);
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

// Monime's webhook payload nesting varies by event type, so instead of
// hard-coding a path we collect every string in the payload and match it
// against stored payment code ids / order references. Settlement still
// re-queries Monime inside settleOrder(), so a wrong match cannot mark anything paid.
function collectStrings(node: unknown, out: string[], depth = 0): void {
  if (depth > 6 || out.length > 60) return;
  if (typeof node === 'string') {
    out.push(node);
    return;
  }
  if (Array.isArray(node)) {
    for (const value of node) collectStrings(value, out, depth + 1);
    return;
  }
  if (node && typeof node === 'object') {
    for (const value of Object.values(node)) collectStrings(value, out, depth + 1);
  }
}

async function resolveMonime(payload: Record<string, unknown>): Promise<{ orderId?: string; providerReference?: string }> {
  const candidates: string[] = [];
  collectStrings(payload, candidates);
  if (!candidates.length) return {};

  // 1) a stored payment code id (what we saved as provider_reference)
  const { data: payments } = await ADMIN
    .from('payments')
    .select('order_id, provider_reference')
    .eq('provider', 'monime')
    .in('provider_reference', candidates)
    .limit(1);
  if (payments?.[0]) {
    return { orderId: payments[0].order_id, providerReference: payments[0].provider_reference ?? undefined };
  }

  // 2) the order reference we sent as `reference` on the payment code
  const { data: orders } = await ADMIN
    .from('orders')
    .select('id')
    .in('reference', candidates)
    .limit(1);
  if (orders?.[0]) {
    const { data: stored } = await ADMIN
      .from('payments')
      .select('provider_reference')
      .eq('order_id', orders[0].id)
      .eq('provider', 'monime')
      .limit(1);
    return { orderId: orders[0].id, providerReference: stored?.[0]?.provider_reference ?? undefined };
  }
  return {};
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

    if (provider === 'monime') {
      const event = payload.event as Record<string, unknown> | undefined;
      const eventName = typeof event?.name === 'string' ? event.name : '';

      // Only money-confirmed events are worth settling. Lifecycle noise
      // (created / expired / cancelled) is acknowledged with a 200 so Monime
      // stops retrying. Settlement itself re-queries the payment code inside
      // settleOrder(), so even a premature event cannot mark an order paid.
      const SETTLE_EVENTS = new Set([
        'payment_code.completed',
        'payment_code.processed',
        'payment.completed',
        'payment.processing_completed',
        'checkout_session.completed',
      ]);
      if (eventName && !SETTLE_EVENTS.has(eventName)) {
        return json({ received: true, note: `Ignored ${eventName}` }, 200);
      }

      const resolved = await resolveMonime(payload);
      if (!resolved.orderId || !resolved.providerReference) {
        return json({ received: true, note: 'No matching payment code in event' }, 200);
      }
      const result = await settleOrder(resolved.orderId, provider, resolved.providerReference, {
        verified_via: 'webhook',
        event: eventName || null,
        event_id: event?.id ?? null,
      });
      return json({ received: true, ...result }, result.ok ? 200 : 400);
    }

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
