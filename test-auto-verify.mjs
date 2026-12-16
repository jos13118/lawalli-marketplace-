// E2E test: pending seller can list -> first paid commission -> auto-verified.
// Creates its own throwaway data and cleans up at the end.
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

const keyRes = await call('GET', `${MGMT}/api-keys`, undefined, { Authorization: `Bearer ${PAT}` });
const SERVICE = keyRes.find((k) => k.id === 'service_role').api_key;
const svc = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` };

const SELLER_EMAIL = `test.pending+${Date.now()}@lawalli.test`;
const BUYER_EMAIL = `test.buyer+${Date.now()}@lawalli.test`;
const PASS = 'TestPass123!';
const results = [];
const ok = (step, pass, info) => { results.push({ step, pass, info }); console.log(`${pass ? 'PASS' : 'FAIL'} — ${step}${info ? ` (${info})` : ''}`); };

let seller, buyer, orderId, productId;
try {
  // 1. pending seller + buyer
  seller = await call('POST', `${SB}/auth/v1/admin/users`, {
    email: SELLER_EMAIL, password: PASS, email_confirm: true,
    user_metadata: { role: 'seller', username: `tp_${Date.now().toString(36)}`, display_name: 'Pending Test Seller' },
  }, svc);
  buyer = await call('POST', `${SB}/auth/v1/admin/users`, {
    email: BUYER_EMAIL, password: PASS, email_confirm: true,
    user_metadata: { role: 'buyer', username: `tb_${Date.now().toString(36)}`, display_name: 'Test Buyer' },
  }, svc);

  const sellerRow = (await call('GET', `${SB}/rest/v1/profiles?id=eq.${seller.id}&select=seller_status,role`, undefined, { apikey: ANON }))[0];
  ok('seller starts pending', sellerRow?.seller_status === 'pending' && sellerRow?.role === 'seller', JSON.stringify(sellerRow));

  // 2. seller signs in and creates a listing (previously blocked by RLS)
  const sTok = await call('POST', `${SB}/auth/v1/token?grant_type=password`, { email: SELLER_EMAIL, password: PASS }, { apikey: ANON });
  const sAuth = { apikey: ANON, Authorization: `Bearer ${sTok.access_token}` };
  const cats = await call('GET', `${SB}/rest/v1/categories?select=id&limit=1`, undefined, { apikey: ANON });
  let listed = false, listErr = '';
  try {
    const prod = await call('POST', `${SB}/rest/v1/products`, {
      seller_id: seller.id, category_id: cats[0].id,
      title: `E2E Pending Listing ${Date.now()}`, slug: `e2e-pending-${Date.now()}`,
      description: 'test', price_usd: 10, quantity: 1, status: 'active',
    }, { ...sAuth, Prefer: 'return=representation' });
    productId = prod[0]?.id ?? prod.id;
    listed = true;
  } catch (e) { listErr = String(e.message).slice(0, 200); }
  ok('pending seller can create a listing', listed, listErr);

  // 3. listing is publicly visible
  const pub = await call('GET', `${SB}/rest/v1/products?id=eq.${productId}&select=id`, undefined, { apikey: ANON });
  ok('listing publicly visible', pub.length === 1);

  // 4. paid order (as service role, mimicking create_order_from_cart + provider verification)
  const bTok = await call('POST', `${SB}/auth/v1/token?grant_type=password`, { email: BUYER_EMAIL, password: PASS }, { apikey: ANON });
  const bAuth = { apikey: ANON, Authorization: `Bearer ${bTok.access_token}` };
  const order = await call('POST', `${SB}/rest/v1/orders`, {
    reference: `LWL-E2E-${Date.now()}`, buyer_id: buyer.id, status: 'pending_payment',
    subtotal_usd: 10, commission_rate: 10, commission_usd: 1, total_usd: 10, currency: 'USD',
  }, { ...svc, Prefer: 'return=representation' });
  orderId = (order[0] ?? order).id;
  await call('POST', `${SB}/rest/v1/order_items`, {
    order_id: orderId, product_id: productId, seller_id: seller.id,
    title_snapshot: 'E2E Pending Listing', price_usd: 10, quantity: 1,
    commission_rate: 10, commission_usd: 1, seller_earnings_usd: 9,
  }, svc);

  // 5. verify payment -> commission collected -> auto-verify must fire
  await call('POST', `${SB}/rest/v1/rpc/verify_order_payment`, {
    p_order_id: orderId, p_provider: 'paystack', p_provider_reference: `E2E-${Date.now()}`,
    p_amount_usd: 10, p_method: 'card',
  }, { apikey: ANON, Authorization: `Bearer ${SERVICE}` });

  const after = (await call('GET', `${SB}/rest/v1/profiles?id=eq.${seller.id}&select=seller_status,seller_approved_at`, undefined, { apikey: ANON }))[0];
  ok('seller auto-verified after commission paid', after?.seller_status === 'approved' && !!after?.seller_approved_at, JSON.stringify(after));

  const notif = await call('GET', `${SB}/rest/v1/notifications?user_id=eq.${seller.id}&type=eq.seller_status&select=id,title`, undefined, svc);
  ok('verification notification sent', notif.length >= 1, notif[0]?.title);

  const audit = await call('GET', `${SB}/rest/v1/audit_logs?action=eq.auto_verify_seller&entity_id=eq.${seller.id}&select=id,data`, undefined, svc);
  ok('audit log written', audit.length >= 1, JSON.stringify(audit[0]?.data));

  // 6. idempotency: verifying again must not duplicate anything
  await call('POST', `${SB}/rest/v1/rpc/verify_order_payment`, {
    p_order_id: orderId, p_provider: 'paystack', p_provider_reference: `E2E-${Date.now()}`,
    p_amount_usd: 10, p_method: 'card',
  }, { apikey: ANON, Authorization: `Bearer ${SERVICE}` });
  const audit2 = await call('GET', `${SB}/rest/v1/audit_logs?action=eq.auto_verify_seller&entity_id=eq.${seller.id}&select=id`, undefined, svc);
  ok('second verify is idempotent (1 audit row)', audit2.length === 1, `count=${audit2.length}`);

  // 7. verified seller can still be managed by admin (manual reject still works)
  const aTok = await call('POST', `${SB}/auth/v1/token?grant_type=password`, {
    email: 'admin@lawalli.com', password: 'Lawalli#Admin2026',
  }, { apikey: ANON });
  const reject = await call('POST', `${SB}/rest/v1/rpc/admin_set_seller_status`, {
    p_user_id: seller.id, p_status: 'rejected', p_note: 'e2e cleanup check',
  }, { apikey: ANON, Authorization: `Bearer ${aTok.access_token}` });
  ok('admin can still override manually', reject === true);
} catch (e) {
  ok('test run completed without exception', false, String(e.message).slice(0, 300));
} finally {
  // cleanup: orders/items cascade from order delete; products, users, notifications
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
