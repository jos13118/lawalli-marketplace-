// Shared helpers for Lawalli payment edge functions.
// Runs on Supabase Edge Functions (Deno).

export const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

export async function hmac(secret: string, payload: string, algo: 'SHA-256' | 'SHA-512'): string {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: algo },
    false,
    ['sign'],
  );
  const buf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function requireSecret(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing environment secret: ${supabaseHint(name)}`);
  return value;
}

function supabaseHint(name: string): string {
  return `${name} — set it with: supabase secrets set ${name}=...`;
}

/** Convert a USD amount to the provider's minor/major unit format. */
export function toMinorUnits(amountUsd: number, currency: string): number {
  const zeroDecimal = ['NGN', 'KES', 'UGX', 'TZS', 'XOF', 'JPY', 'KRW', 'VND'];
  return zeroDecimal.includes(currency.toUpperCase())
    ? Math.round(amountUsd)
    : Math.round(amountUsd * 100);
}

export type ProviderResult = {
  providerReference: string;
  redirectUrl: string;
  raw: Record<string, unknown>;
};

export type ProviderVerification = {
  verified: boolean;
  amount?: number;
  currency?: string;
  method?: string;
  raw: Record<string, unknown>;
};
