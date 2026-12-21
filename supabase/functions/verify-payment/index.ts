// POST /functions/v1/verify-payment
// Asks the provider (server-to-server) whether the money actually arrived,
// then settles the order through the `verify_order_payment` SQL function.
// Client claims are ignored — only the provider's response counts.

import { corsHeaders, json } from '../_shared/payments.ts';
import { isProvider } from '../_shared/providers.ts';
// settleOrder lives in a side-effect-free module: importing this entrypoint
// from payment-webhook would register a second Deno.serve handler.
import { ADMIN, settleOrder } from '../_shared/settle.ts';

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
