// POST /functions/v1/create-payment
// Creates the payment instruction with the selected provider (a hosted checkout
// session for most gateways, a USSD payment code for Monime).
// The order is NEVER marked paid here — only `verify-payment` or a signed
// provider webhook can do that, after the provider itself confirms the money.

import { corsHeaders, json } from '../_shared/payments.ts';
import { createPayment, isProvider, providerConfigured } from '../_shared/providers.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const ADMIN = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false } },
);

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
    const country: string = (body?.country ?? '').toUpperCase();

    if (!orderId) return json({ error: 'order_id is required' }, 400);
    if (!provider || !isProvider(provider)) return json({ error: 'Unsupported payment provider' }, 400);

    const { data: order, error: orderError } = await ADMIN
      .from('orders')
      .select('id, reference, buyer_id, status, total_usd, currency, buyer_note')
      .eq('id', orderId)
      .single();

    if (orderError || !order) return json({ error: 'Order not found' }, 404);
    if (order.buyer_id !== userData.user.id) return json({ error: 'Not your order' }, 403);
    if (!['pending_payment', 'payment_processing'].includes(order.status)) {
      return json({ error: `Order is not payable (status: ${order.status})` }, 409);
    }

    // Provider eligibility: administrator switch + country/currency support.
    const { data: settingsRow } = await ADMIN.from('settings').select('value').eq('key', 'payment_providers').single();
    const providers: Array<Record<string, unknown>> = settingsRow?.value ?? [];
    const config = providers.find((p) => p.id === provider);

    if (!config || config.enabled !== true) return json({ error: 'Payment provider is disabled' }, 403);

    // Readiness first: a gateway that is switched on but has no API key would
    // otherwise detonate halfway through the buyer's payment with a bare 500.
    if (!providerConfigured(provider)) {
      const ready = providers.filter(
        (p) =>
          p.id !== provider &&
          p.enabled === true &&
          typeof p.id === 'string' &&
          isProvider(p.id) &&
          providerConfigured(p.id),
      );
      const hint = ready.length
        ? ` Please pay with ${ready.map((p) => p.name).join(' or ')}.`
        : ' Please contact support — no payment gateway is configured yet.';
      return json(
        {
          error: `${String(config.name ?? provider)} is not configured for payments yet.${hint}`,
          code: 'provider_not_configured',
        },
        503,
      );
    }

    const supportedCountries = (config.countries as string[] | undefined) ?? [];
    const supportedCurrencies = (config.currencies as string[] | undefined) ?? [];
    if (country && supportedCountries.length && !supportedCountries.includes(country)) {
      return json({ error: `${config.name} is not available in ${country}` }, 400);
    }
    if (supportedCurrencies.length && !supportedCurrencies.includes(order.currency)) {
      return json({ error: `${config.name} does not support ${order.currency}` }, 400);
    }

    const { data: profile } = await ADMIN.from('profiles').select('email, username').eq('id', userData.user.id).single();
    const email = userData.user.email ?? `${profile?.username ?? 'buyer'}@lawalli.local`;

    // Prices are stored in USD but the buyer checks out in their own currency.
    // Convert with the same rate verify-payment will use, so the amount the
    // gateway charges matches the amount shown on screen.
    const rate = await (async () => {
      const code = (order.currency ?? 'USD').toUpperCase();
      if (code === 'USD') return 1;
      try {
        const { data } = await ADMIN.from('settings').select('value').eq('key', 'currencies').single();
        const list = (data?.value ?? []) as Array<{ code: string; rate: number }>;
        const r = Number(list.find((c) => c.code === code)?.rate);
        return Number.isFinite(r) && r > 0 ? r : 1;
      } catch {
        return 1;
      }
    })();

    const { data: urlSetting } = await ADMIN.from('settings').select('value').eq('key', 'platform').single();
    // Where the buyer comes back to. Never fall through to localhost in
    // production — that would hand a real buyer a dead URL.
    const origin = req.headers.get('origin') ?? req.headers.get('referer') ?? '';
    const originUrl = origin ? (() => { try { return new URL(origin).origin; } catch { return ''; } })() : '';
    const siteUrl =
      (urlSetting?.value as { site_url?: string } | undefined)?.site_url ||
      Deno.env.get('SITE_URL') ||
      originUrl ||
      'http://localhost:5173';

    // What this order already holds at the provider, so a repeat click reuses a
    // still-live payment code instead of duplicating it (or reviving a dead one).
    const { data: paymentRow } = await ADMIN
      .from('payments')
      .select('provider_reference')
      .eq('order_id', order.id)
      .eq('provider', provider)
      .maybeSingle();
    const existingReference = (paymentRow?.provider_reference ?? null) as string | null;

    const result = await createPayment(provider, {
      reference: order.reference,
      amountUsd: Number(order.total_usd),
      currency: order.currency,
      currencyRate: rate,
      email,
      callbackUrl: `${siteUrl}/checkout/callback?order=${order.id}`,
      description: `Salone order ${order.reference}`,
      // Reuse the code this order already holds while it is still dialable.
      existingReference: existingReference ?? undefined,
    });

    await ADMIN.from('payments').update({
      provider,
      provider_reference: result.providerReference,
      status: 'pending',
      // Keep Monime's own payload (USSD string, expiry, ids) for the audit log.
      raw: { ...result.raw, ussd_code: result.ussdCode ?? null, expires_at: result.expiresAt ?? null },
    }).eq('order_id', order.id).eq('status', 'pending');

    await ADMIN.from('orders').update({
      status: 'payment_processing',
      payment_provider: provider,
      payment_reference: result.providerReference,
    }).eq('id', order.id);

    // Monime payment codes have no hosted page: send the buyer to our own
    // callback page, which shows the USSD string to dial and polls for payment.
    const url =
      provider === 'monime' && result.ussdCode
        ? `${siteUrl}/checkout/callback?order=${order.id}&status=pending&provider=monime&ussd=${encodeURIComponent(
            result.ussdCode,
          )}`
        : result.redirectUrl;

    return json({
      url,
      reference: order.reference,
      provider_reference: result.providerReference,
      ussd_code: result.ussdCode ?? null,
      expires_at: result.expiresAt ?? null,
    });
  } catch (err) {
    console.error('create-payment error', err);
    return json({ error: err instanceof Error ? err.message : 'Payment initialization failed' }, 500);
  }
});
