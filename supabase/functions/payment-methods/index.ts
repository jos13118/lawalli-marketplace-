// GET /functions/v1/payment-methods
// Public, read-only: which gateways the administrator has switched on AND which
// have their credentials configured server-side. Answers booleans only — never a
// secret — so checkout can skip a gateway that would otherwise fail mid-payment
// with "Missing environment secret: ...".
//
// Deploy with --no-verify-jwt: the page needs this before a session matters, and
// there is nothing here an anonymous caller can learn that the UI does not show.

import { corsHeaders, json } from '../_shared/payments.ts';
import { PROVIDERS, providerConfigured } from '../_shared/providers.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const ADMIN = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false } },
);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'GET') return json({ error: 'Method not allowed' }, 405);

  try {
    const { data } = await ADMIN
      .from('settings')
      .select('value')
      .eq('key', 'payment_providers')
      .single();

    const configured_in_settings = (data?.value ?? []) as Array<{
      id: string;
      name?: string;
      enabled?: boolean;
    }>;

    const providers = PROVIDERS.map((id) => {
      const cfg = configured_in_settings.find((p) => p.id === id);
      const enabled = cfg?.enabled === true;
      const configured = providerConfigured(id);
      return {
        id,
        name: cfg?.name ?? id,
        enabled,
        configured,
        available: enabled && configured,
      };
    });

    return json({ providers, generated_at: new Date().toISOString() });
  } catch (err) {
    console.error('payment-methods error', err);
    return json(
      { error: err instanceof Error ? err.message : 'Could not read payment methods' },
      500,
    );
  }
});
