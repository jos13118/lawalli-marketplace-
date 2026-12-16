// E2E test: secure account delivery for eFootball listings.
// seller lists w/ credentials -> buyer pays -> credentials unlock for that
// buyer only -> listing locks + goes sold_out -> audit row. Cleans up after.
const REF = 'xtexxmpfpzvcmxleciqc';
const PAT = process.env.SUPABASE_ACCESS_TOKEN ?? '';
const ANON =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh0ZXh4bXBmcHp2Y214bGVjaXFjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczMzQ2NDMsImV4cCI6MjExMjkxMDY0M30.T6DRxTqn2HoOZAEhgH8OYWBsLix9AveuxvV77DFOrio';
const SB = `https://${REF}.supabase.co`;
const MGMT = `https://api.supabase.com/v1/projects/${REF}`;
const EFOOTBALL_CATEGORY = '80628aa0-540a-4f8b-815b-73bf83b50f8b';
const PLAIN_PASSWORD = 'SuperSecret#2026';
const PLAIN_EMAIL = 'efootball.owner@example.com';

async function call(method, url, body, headers = {}) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let parsed;
  try { parsed = JSON.parse(text); } catch { parsed = text; }
  if (!res.ok) {
    const err = new Error(`${method} ${url} -> ${res.status}: ${text.slice(0, 400)}`);
    err.status = res.status;
    err.body = text;
    throw err;
  }
  return parsed;
}

const keyRes = await call('GET', `${MGMT}/api-keys`, undefined, { Authorization: `Bearer ${PAT}` });
const SERVICE = keyRes.find((k) => k.id === 'service_role').api_key;
const svc = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` };

const SELLER_EMAIL = `test.cred.seller+${Date.now()}@lawalli.test`;
const BUYER_EMAIL = `test.cred.buyer+${Date.now()}@lawalli.test`;
const STRANGER_EMAIL = `test.cred.stranger+${Date.now()}@lawalli.test`;
const PASS = 'TestPass123!';
const results = [];
const ok = (step, pass, info) => {
  results.push({ step, pass });
  console.log(`${pass ? 'PASS' : 'FAIL'} — ${step}${info ? ` (${info})` : ''}`);
};

let seller, buyer, stranger, productId, orderId;
try {
  // ---------------------------------------------------------------- accounts
  seller = await call('POST', `${SB}/auth/v1/admin/users`, {
    email: SELLER_EMAIL, password: PASS, email_confirm: true,
    user_metadata: { role: 'seller', username: `cs_${Date.now().toString(36)}`, display_name: 'Cred Test Seller' },
  }, svc);
  buyer = await call('POST', `${SB}/auth/v1/admin/users`, {
    email: BUYER_EMAIL, password: PASS, email_confirm: true,
    user_metadata: { role: 'buyer', username: `cb_${Date.now().toString(36)}`, display_name: 'Cred Test Buyer' },
  }, svc);
  stranger = await call('POST', `${SB}/auth/v1/admin/users`, {
    email: STRANGER_EMAIL, password: PASS, email_confirm: true,
    user_metadata: { role: 'buyer', username: `cx_${Date.now().toString(36)}`, display_name: 'Stranger Buyer' },
  }, svc);

  const tok = (email) => call('POST', `${SB}/auth/v1/token?grant_type=password`, { email, password: PASS }, { apikey: ANON });
  const sTok = await tok(SELLER_EMAIL);
  const bTok = await tok(BUYER_EMAIL);
  const xTok = await tok(STRANGER_EMAIL);
  const sAuth = { apikey: ANON, Authorization: `Bearer ${sTok.access_token}` };
  const bAuth = { apikey: ANON, Authorization: `Bearer ${bTok.access_token}` };
  const xAuth = { apikey: ANON, Authorization: `Bearer ${xTok.access_token}` };

  // ------------------------------------------------- 1. seller lists account
  const prod = await call('POST', `${SB}/rest/v1/products`, {
    seller_id: seller.id,
    category_id: EFOOTBALL_CATEGORY,
    title: `E2E eFootball Account ${Date.now()}`,
    slug: `e2e-cred-${Date.now()}`,
    description: 'e2e credential delivery test listing',
    price_usd: 25,
    quantity: 1,
    status: 'active',
    instant_delivery: true,
    stock_name: 'Legend Squad E2E',
    game_name: 'eFootball 2026',
    efootball_rating: 2870,
    division_pvp: 3,
    division_ai: 5,
    coin_amount: 125000,
  }, { ...sAuth, Prefer: 'return=representation' });
  productId = (prod[0] ?? prod).id;
  ok('seller created eFootball listing with credentials', Boolean(productId));

  // credentials go through their own write-only table (same call the app makes)
  await call('POST', `${SB}/rest/v1/product_credentials`, {
    product_id: productId,
    seller_id: seller.id,
    account_email: PLAIN_EMAIL,
    account_password: PLAIN_PASSWORD,
  }, { ...sAuth, Prefer: 'return=representation' });
  // same follow-up call the app makes once the credential row exists
  await call('PATCH', `${SB}/rest/v1/products?id=eq.${productId}`, { has_credentials: true }, sAuth);

  // ------------------------------------- 2. at rest: plaintext never stored
  const stored = (await call(
    'GET',
    `${SB}/rest/v1/products?id=eq.${productId}&select=has_credentials,delivery_type,stock_name,efootball_rating,division_pvp,division_ai,coin_amount`,
    undefined, svc,
  ))[0];
  const storedCred = (await call(
    'GET', `${SB}/rest/v1/product_credentials?product_id=eq.${productId}&select=account_password`, undefined, svc,
  ))[0];
  ok('plaintext password nulled on the credential row', storedCred.account_password == null, String(storedCred.account_password));
  ok('listing flagged has_credentials / delivery_type=account',
    stored.has_credentials === true && stored.delivery_type === 'account',
    `${stored.has_credentials}/${stored.delivery_type}`);
  ok('eFootball fields stored',
    stored.efootball_rating === 2870 && stored.division_pvp === 3 && stored.division_ai === 5 && stored.coin_amount === 125000,
    JSON.stringify(stored));
  ok('custom stock name stored', stored.stock_name === 'Legend Squad E2E');

  const credRow = (await call(
    'GET', `${SB}/rest/v1/product_credentials?product_id=eq.${productId}&select=account_email,account_password_enc,locked_at`,
    undefined, svc,
  ))[0];
  ok('ciphertext written to product_credentials',
    Boolean(credRow?.account_password_enc) && !String(credRow.account_password_enc).includes(PLAIN_PASSWORD),
    String(credRow?.account_password_enc).slice(0, 40));

  // -------------------------------------------------- 3. buyers can't read
  const anonCreds = await call('GET', `${SB}/rest/v1/product_credentials?product_id=eq.${productId}&select=product_id`, undefined, { apikey: ANON });
  ok('anon sees 0 credential rows', Array.isArray(anonCreds) && anonCreds.length === 0, `n=${anonCreds.length}`);

  const buyerCreds = await call('GET', `${SB}/rest/v1/product_credentials?product_id=eq.${productId}&select=product_id`, undefined, bAuth);
  ok('authenticated non-owner sees 0 credential rows', buyerCreds.length === 0, `n=${buyerCreds.length}`);

  // --------------------------------------------------- 4. create the order
  const order = await call('POST', `${SB}/rest/v1/orders`, {
    reference: `LWL-CRED-${Date.now()}`, buyer_id: buyer.id, status: 'pending_payment',
    subtotal_usd: 25, commission_rate: 10, commission_usd: 2.5, total_usd: 25, currency: 'USD',
  }, { ...svc, Prefer: 'return=representation' });
  orderId = (order[0] ?? order).id;
  await call('POST', `${SB}/rest/v1/order_items`, {
    order_id: orderId, product_id: productId, seller_id: seller.id,
    title_snapshot: 'E2E eFootball Account', price_usd: 25, quantity: 1,
    commission_rate: 10, commission_usd: 2.5, seller_earnings_usd: 22.5,
  }, svc);

  // pre-payment: no reveal for anyone
  let prePayBlocked = false;
  try {
    await call('POST', `${SB}/rest/v1/rpc/reveal_order_credentials`, { p_order_id: orderId }, bAuth);
  } catch (e) { prePayBlocked = e.status === 403 || /Payment has not been confirmed/i.test(e.body); }
  ok('credentials locked before payment', prePayBlocked);

  // create_order_from_cart decrements stock at order time; we bypassed it with
  // a raw insert, so reproduce its effect (quantity -> 0) before verifying.
  await call('PATCH', `${SB}/rest/v1/products?id=eq.${productId}`, { quantity: 0 }, svc);

  // -------------------------------------------------- 5. payment confirms
  await call('POST', `${SB}/rest/v1/rpc/verify_order_payment`, {
    p_order_id: orderId, p_provider: 'paystack', p_provider_reference: `E2ECRED-${Date.now()}`,
    p_amount_usd: 25, p_method: 'card',
  }, { apikey: ANON, Authorization: `Bearer ${SERVICE}` });

  const paidOrder = (await call('GET', `${SB}/rest/v1/orders?id=eq.${orderId}&select=status`, undefined, svc))[0];
  ok('order marked paid', ['paid', 'in_delivery', 'delivered', 'completed'].includes(paidOrder.status), paidOrder.status);

  const item = (await call('GET', `${SB}/rest/v1/order_items?order_id=eq.${orderId}&select=delivery_status`, undefined, svc))[0];
  ok('order item auto-delivered', item.delivery_status === 'delivered', item.delivery_status);

  const soldOut = (await call('GET', `${SB}/rest/v1/products?id=eq.${productId}&select=status`, undefined, svc))[0];
  ok('single-unit listing marked sold_out', soldOut.status === 'sold_out', soldOut.status);

  const locked = (await call('GET', `${SB}/rest/v1/product_credentials?product_id=eq.${productId}&select=locked_at`, undefined, svc))[0];
  ok('credentials locked after sale', Boolean(locked?.locked_at), String(locked?.locked_at));

  const audit = await call('GET', `${SB}/rest/v1/audit_logs?action=eq.account_delivered&entity_id=eq.${orderId}&select=id`, undefined, svc);
  ok('account_delivered audit row written', audit.length >= 1, `n=${audit.length}`);

  // ------------------------------------------- 6. stranger still can't see
  let strangerBlocked = false;
  try {
    await call('POST', `${SB}/rest/v1/rpc/reveal_order_credentials`, { p_order_id: orderId }, xAuth);
  } catch (e) { strangerBlocked = /Not allowed/i.test(e.body) || e.status === 403; }
  ok('stranger cannot reveal another buyer order', strangerBlocked);

  // anon cannot call the RPC at all
  let anonBlocked = false;
  try {
    await call('POST', `${SB}/rest/v1/rpc/reveal_order_credentials`, { p_order_id: orderId }, { apikey: ANON });
  } catch (e) { anonBlocked = e.status === 401 || e.status === 403; }
  ok('anon cannot call reveal_order_credentials', anonBlocked);

  // ---------------------------------------- 7. the real buyer gets them
  const revealed = await call('POST', `${SB}/rest/v1/rpc/reveal_order_credentials`, { p_order_id: orderId }, bAuth);
  const hit = Array.isArray(revealed) ? revealed[0] : null;
  ok('buyer receives credentials', hit?.account_email === PLAIN_EMAIL, hit?.account_email);
  ok('password decrypts to the original', hit?.account_password === PLAIN_PASSWORD, String(hit?.account_password).slice(0, 3) + '***');
  ok('reveal carries rating/divisions/coin balance',
    hit?.efootball_rating === 2870 && hit?.division_pvp === 3 && hit?.division_ai === 5 && hit?.coin_amount === 125000,
    JSON.stringify({ r: hit?.efootball_rating, p: hit?.division_pvp, a: hit?.division_ai, c: hit?.coin_amount }));
  ok('reveal carries the custom stock name', hit?.stock_name === 'Legend Squad E2E', hit?.stock_name);

  // --------------------------------- 8. seller cannot edit after the sale
  let editBlocked = false;
  try {
    await call('PATCH', `${SB}/rest/v1/product_credentials?product_id=eq.${productId}`, {
      account_email: 'hacked@example.com',
    }, { ...sAuth, Prefer: 'return=minimal' });
  } catch (e) { editBlocked = true; }
  const afterEdit = (await call('GET', `${SB}/rest/v1/product_credentials?product_id=eq.${productId}&select=account_email`, undefined, svc))[0];
  ok('credentials immutable after sale',
    (editBlocked || afterEdit.account_email === PLAIN_EMAIL) && afterEdit.account_email === PLAIN_EMAIL,
    afterEdit.account_email);

  // ------------------------------------ 9. coins category never gets creds
  const COINS_CATEGORY = 'acf7b7e2-f536-406b-a4dc-fa7454686890';
  const coinProd = await call('POST', `${SB}/rest/v1/products`, {
    seller_id: seller.id, category_id: COINS_CATEGORY,
    title: `E2E Coins ${Date.now()}`, slug: `e2e-coins-${Date.now()}`,
    description: 'e2e coins', price_usd: 5, quantity: 10, status: 'active',
    coin_amount: 999,
  }, { ...sAuth, Prefer: 'return=representation' });
  const coinId = (coinProd[0] ?? coinProd).id;
  const coinRow = (await call('GET', `${SB}/rest/v1/products?id=eq.${coinId}&select=delivery_type,has_credentials,coin_amount`, undefined, svc))[0];
  ok('coins listing forced to digital delivery, no credentials, no coin field',
    coinRow.delivery_type === 'digital' && coinRow.has_credentials === false && coinRow.coin_amount == null,
    JSON.stringify(coinRow));
  await call('DELETE', `${SB}/rest/v1/products?id=eq.${coinId}`, undefined, svc);
} catch (e) {
  ok('test run completed without exception', false, String(e.message).slice(0, 400));
} finally {
  try { if (orderId) await call('DELETE', `${SB}/rest/v1/audit_logs?entity_id=eq.${orderId}`, undefined, svc); } catch {}
  try { if (orderId) await call('DELETE', `${SB}/rest/v1/orders?id=eq.${orderId}`, undefined, svc); } catch {}
  // delivered listings refuse deletion until their credential row is gone
  try {
    if (productId) {
      await call('DELETE', `${SB}/rest/v1/product_credentials?product_id=eq.${productId}`, undefined, svc);
      await call('PATCH', `${SB}/rest/v1/products?id=eq.${productId}`, { has_credentials: false }, svc);
      await call('DELETE', `${SB}/rest/v1/products?id=eq.${productId}`, undefined, svc);
    }
  } catch {}
  for (const u of [seller, buyer, stranger]) {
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
