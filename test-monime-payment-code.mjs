// E2E test: Monime payment-code (USSD) checkout flow.
//
// Proves that the real create-payment -> verify-payment path works against
// Monime's API and, critically, that NOBODY can get the order marked paid
// before the money has actually arrived.
//
// Requires: SUPABASE_ACCESS_TOKEN (Supabase personal access token)
const REF = 'xtexxmpfpzvcmxleciqc';
const PAT = process.env.SUPABASE_ACCESS_TOKEN ?? '';
const ANON =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh0ZXh4bXBmcHp2Y214bGVjaXFjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczMzQ2NDMsImV4cCI6MjExMjkxMDY0M30.T6DRxTqn2HoOZAEhgH8OYWBsLix9AveuxvV77DFOrio';
const SB = `https://${REF}.supabase.co`;
const MGMT = `https://api.supabase.com/v1/projects/${REF}`;

async function call(method, url, body, headers = {}) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let parsed;
  try { parsed = JSON.parse(text); } catch { parsed = text; }
  if (!res.ok) throw new Error(`${method} ${url} -> ${res.status}: ${text.slice(0, 500)}`);
  return parsed;
}

/** Never throws — returns {ok:false} so a negative assertion can pass. */
async function tryCall(method, url, body, headers = {}) {
  try {
    const data = await call(method, url, body, headers);
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: String(e.message).slice(0, 400) };
  }
}

const keyRes = await call('GET', `${MGMT}/api-keys`, undefined, { Authorization: `Bearer ${PAT}` });
const SERVICE = keyRes.find((k) => k.id === 'service_role').api_key;
const svc = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` };

const SELLER_EMAIL = `test.monime.seller+${Date.now()}@lawalli.test`;
const BUYER_EMAIL = `test.monime.buyer+${Date.now()}@lawalli.test`;
const PASS = 'TestPass123!';
const results = [];
const ok = (step, pass, info) => {
  results.push({ step, pass, info });
  console.log(`${pass ? 'PASS' : 'FAIL'} — ${step}${info ? ` (${info})` : ''}`);
};

let seller, buyer, orderId, productId, providerReference;
try {
  // 1. throwaway seller + buyer
  seller = await call('POST', `${SB}/auth/v1/admin/users`, {
    email: SELLER_EMAIL, password: PASS, email_confirm: true,
    user_metadata: { role: 'seller', username: `ms_${Date.now().toString(36)}`, display_name: 'Monime Test Seller' },
  }, svc);
  buyer = await call('POST', `${SB}/auth/v1/admin/users`, {
    email: BUYER_EMAIL, password: PASS, email_confirm: true,
    user_metadata: { role: 'buyer', username: `mb_${Date.now().toString(36)}`, display_name: 'Monime Test Buyer' },
  }, svc);

  // 2. seller lists an eFootball account
  const cats = await call('GET', `${SB}/rest/v1/categories?select=id&limit=1`, undefined, { apikey: ANON });
  const prod = await call('POST', `${SB}/rest/v1/products`, {
    seller_id: seller.id, category_id: cats[0].id,
    title: `E2E Monime Listing ${Date.now()}`, slug: `e2e-monime-${Date.now()}`,
    description: 'test', price_usd: 10, quantity: 1, status: 'active',
  }, { ...svc, Prefer: 'return=representation' });
  productId = (prod[0] ?? prod).id;
  ok('listing created', Boolean(productId));

  // 3. buyer places a pending order
  const order = await call('POST', `${SB}/rest/v1/orders`, {
    reference: `LWL-MON-${Date.now()}`, buyer_id: buyer.id, status: 'pending_payment',
    subtotal_usd: 10, commission_rate: 5, commission_usd: 0.5, total_usd: 10, currency: 'SLE',
  }, { ...svc, Prefer: 'return=representation' });
  orderId = (order[0] ?? order).id;
  await call('POST', `${SB}/rest/v1/order_items`, {
    order_id: orderId, product_id: productId, seller_id: seller.id,
    title_snapshot: 'E2E Monime Listing', price_usd: 10, quantity: 1,
    commission_rate: 5, commission_usd: 0.5, seller_earnings_usd: 9.5,
  }, svc);
  // pending payment shell — mirrors what create_order_from_cart inserts
  await call('POST', `${SB}/rest/v1/payments`, {
    order_id: orderId, provider: 'monime', amount_usd: 10, currency: 'SLE', status: 'pending',
  }, svc);
  ok('order created (pending_payment)', Boolean(orderId));

  // 4. buyer signs in and starts checkout with Monime
  const bTok = await call('POST', `${SB}/auth/v1/token?grant_type=password`,
    { email: BUYER_EMAIL, password: PASS }, { apikey: ANON });
  const bAuth = { apikey: ANON, Authorization: `Bearer ${bTok.access_token}` };

  const checkout = await call('POST', `${SB}/functions/v1/create-payment`, {
    order_id: orderId, provider: 'monime', country: 'SL',
  }, bAuth);
  providerReference = checkout.provider_reference;

  ok('create-payment returned a provider_reference', /^pmc-/.test(providerReference ?? ''), providerReference);
  ok('create-payment returned a USSD code', /^\*[\d*#]+$/.test(checkout.ussd_code ?? ''), checkout.ussd_code);
  ok(
    'buyer is sent to our own pending-payment page',
    typeof checkout.url === 'string'
      && checkout.url.includes('/checkout/callback')
      && checkout.url.includes('status=pending')
      && checkout.url.includes('ussd='),
    String(checkout.url).slice(0, 140),
  );
  ok('payment code expiry returned', Boolean(checkout.expires_at), checkout.expires_at);

  // 5. the order must be payment_processing — NOT paid
  const mid = (await call('GET', `${SB}/rest/v1/orders?id=eq.${orderId}&select=status,payment_reference`, undefined, svc))[0];
  ok('order is payment_processing (not paid)', mid?.status === 'payment_processing', mid?.status);
  ok('order stores the pmc reference', mid?.payment_reference === providerReference, mid?.payment_reference);

  // 6. the USSD code is persisted for the audit log
  const pay = (await call('GET', `${SB}/rest/v1/payments?order_id=eq.${orderId}&select=provider,provider_reference,raw,status`, undefined, svc))[0];
  ok('payment row uses provider monime', pay?.provider === 'monime', pay?.provider);
  ok('payment row stores the pmc reference', pay?.provider_reference === providerReference, pay?.provider_reference);
  ok('payment row stores the USSD code', pay?.raw?.ussd_code === checkout.ussd_code, pay?.raw?.ussd_code);
  ok('payment row still pending', pay?.status === 'pending', pay?.status);

  // 6b. the amount must be converted USD -> SLE with the configured rate,
  //     otherwise the buyer would be charged $10 worth of Le instead of Le 454.
  const curCfg = await call('GET', `${SB}/rest/v1/settings?key=eq.currencies&select=value`, undefined, svc);
  const sleRate = Number((curCfg[0]?.value ?? []).find((c) => c.code === 'SLE')?.rate ?? 0);
  const expectedMinor = Math.round(10 * sleRate * 100);
  const charged = pay?.raw?.result?.amount;
  ok(
    `gateway is charged ${sleRate}x the USD price (Le ${(10 * sleRate).toFixed(2)})`,
    charged?.currency === 'SLE' && charged?.value === expectedMinor,
    `rate=${sleRate} expected=${expectedMinor} got=${JSON.stringify(charged)}`,
  );

  // 7. THE CRITICAL ONE — nobody can mark this paid before the money arrives.
  //    Monime reports the code as `pending`, so verify-payment must refuse.
  const early = await tryCall('POST', `${SB}/functions/v1/verify-payment`, {
    order_id: orderId, provider: 'monime', provider_reference: providerReference,
  }, bAuth);
  ok('verify-payment REFUSES before money arrives', early.ok === false, early.ok ? JSON.stringify(early.data) : early.error);

  const still = (await call('GET', `${SB}/rest/v1/orders?id=eq.${orderId}&select=status`, undefined, svc))[0];
  ok('order is STILL not paid after forged verify', !['paid', 'in_delivery', 'delivered', 'completed'].includes(still?.status), still?.status);

  // 8. a wrong provider reference must also be refused
  const wrongRef = await tryCall('POST', `${SB}/functions/v1/verify-payment`, {
    order_id: orderId, provider: 'monime', provider_reference: 'pmc-does-not-exist-123',
  }, bAuth);
  ok('verify-payment REFUSES a bogus reference', wrongRef.ok === false, wrongRef.ok ? JSON.stringify(wrongRef.data) : wrongRef.error);

  // 9. the credentials must stay locked the whole time
  const reveal = await tryCall('POST', `${SB}/rest/v1/rpc/reveal_order_credentials`, {
    p_order_id: orderId,
  }, bAuth);
  const revealed = reveal.ok && Array.isArray(reveal.data) ? reveal.data.length : -1;
  ok('credentials stay locked before payment', revealed === 0 || reveal.ok === false, `revealed=${revealed}`);
} catch (e) {
  ok('test run completed without exception', false, String(e.message).slice(0, 400));
} finally {
  try { if (orderId) await call('DELETE', `${SB}/rest/v1/orders?id=eq.${orderId}`, undefined, svc); } catch {}
  try { if (productId) await call('DELETE', `${SB}/rest/v1/products?id=eq.${productId}`, undefined, svc); } catch {}
  for (const u of [seller, buyer]) {
    if (!u?.id) continue;
    try { await call('DELETE', `${SB}/rest/v1/notifications?user_id=eq.${u.id}`, undefined, svc); } catch {}
    try { await call('DELETE', `${SB}/rest/v1/audit_logs?entity_id=eq.${u.id}`, undefined, svc); } catch {}
    try { await call('DELETE', `${SB}/auth/v1/admin/users/${u.id}`, undefined, svc); } catch {}
  }
  console.log('\ncleanup done');
}

const failed = results.filter((r) => !r.pass);
console.log(`\n=== ${results.length - failed.length}/${results.length} passed ===`);
process.exit(failed.length ? 1 : 0);
