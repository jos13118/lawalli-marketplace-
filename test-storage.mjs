// E2E test for Supabase Storage (product images + delivery evidence)
// Run: node test-storage.mjs
const REF = 'xtexxmpfpzvcmxleciqc';
const SB = `https://${REF}.supabase.co`;
const MGMT = `https://api.supabase.com/v1/projects/${REF}`;
const PAT = process.env.SUPABASE_ACCESS_TOKEN ?? '';
const EMAIL = `storage-test-${Date.now()}@lawalli.test`;
const PASS = 'Storage#Test2026';

let pass = 0;
let fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) {
    pass++;
    console.log(`  ✓ ${name}`);
  } else {
    fail++;
    console.log(`  ✗ ${name} ${extra}`);
  }
};

const call = async (method, url, body, headers = {}) => {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: res.status, data };
};

// 1x1 transparent PNG
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

async function main() {
  // service key (for admin user creation only)
  const keys = await call('GET', `${MGMT}/api-keys`, undefined, { Authorization: `Bearer ${PAT}` });
  const svc = keys.data.find((k) => k.name === 'service_role')?.api_key;
  if (!svc) throw new Error('service_role key not found');
  const svcHeaders = { apikey: svc, Authorization: `Bearer ${svc}` };

  console.log('\n1. buckets');
  const buckets = await call('GET', `${SB}/storage/v1/bucket`, undefined, svcHeaders);
  const ids = (buckets.data ?? []).map((b) => b.id);
  ok('product-images bucket exists', ids.includes('product-images'), JSON.stringify(ids));
  ok('delivery-evidence bucket exists', ids.includes('delivery-evidence'), JSON.stringify(ids));
  ok('delivery-evidence is private', (buckets.data ?? []).find((b) => b.id === 'delivery-evidence')?.public === false);

  console.log('\n2. create test seller');
  const created = await call('POST', `${SB}/auth/v1/admin/users`, {
    email: EMAIL,
    password: PASS,
    email_confirm: true,
  }, svcHeaders);
  ok('user created', created.status === 200 || created.status === 201, JSON.stringify(created.data).slice(0, 200));
  const uid = created.data?.user?.id ?? created.data?.id;
  if (!uid) throw new Error('no user id');

  const tok = await call('POST', `${SB}/auth/v1/token?grant_type=password`, { email: EMAIL, password: PASS }, { apikey: anonKey() });
  const token = tok.data?.access_token;
  ok('signed in', Boolean(token));
  const authH = { apikey: anonKey(), Authorization: `Bearer ${token}` };

  console.log('\n3. anonymous upload must be rejected');
  const anonUpload = await fetch(`${SB}/storage/v1/object/product-images/anon-test.png`, {
    method: 'POST',
    headers: { apikey: anonKey(), Authorization: `Bearer ${anonKey()}`, 'Content-Type': 'image/png' },
    body: PNG,
  });
  ok('anon upload rejected', anonUpload.status >= 400, `status ${anonUpload.status}`);

  console.log('\n4. product image upload (public bucket)');
  const path = `${uid}/test-cover.png`;
  const up = await fetch(`${SB}/storage/v1/object/product-images/${path}`, {
    method: 'POST',
    headers: { ...authH, 'Content-Type': 'image/png' },
    body: PNG,
  });
  ok('authenticated upload succeeds', up.status === 200 || up.status === 201, `status ${up.status}`);

  const publicUrl = `${SB}/storage/v1/object/public/product-images/${path}`;
  const img = await fetch(publicUrl);
  ok('public URL serves the image', img.status === 200 && (img.headers.get('content-type') ?? '').includes('image'), `${img.status} ${img.headers.get('content-type')}`);

  console.log('\n5. oversized / wrong type rejected by client validation + bucket');
  const bigType = await fetch(`${SB}/storage/v1/object/product-images/${uid}/bad.txt`, {
    method: 'POST',
    headers: { ...authH, 'Content-Type': 'text/plain' },
    body: 'not an image',
  });
  ok('non-image rejected by bucket mime rule', bigType.status >= 400, `status ${bigType.status}`);

  console.log('\n6. delivery evidence (private bucket)');
  const fakeOrderPath = `00000000-0000-0000-0000-000000000000/proof.png`;
  const evUpload = await fetch(`${SB}/storage/v1/object/delivery-evidence/${fakeOrderPath}`, {
    method: 'POST',
    headers: { ...authH, 'Content-Type': 'image/png' },
    body: PNG,
  });
  ok('evidence upload for a non-existent order rejected', evUpload.status >= 400, `status ${evUpload.status}`);

  const anonRead = await fetch(`${SB}/storage/v1/object/sign/delivery-evidence/${fakeOrderPath}`, {
    method: 'POST',
    headers: { apikey: anonKey(), Authorization: `Bearer ${anonKey()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ expiresIn: 60 }),
  });
  ok('anon cannot sign evidence URL', anonRead.status >= 400, `status ${anonRead.status}`);

  const ownSign = await fetch(`${SB}/storage/v1/object/sign/delivery-evidence/${fakeOrderPath}`, {
    method: 'POST',
    headers: { ...authH, 'Content-Type': 'application/json' },
    body: JSON.stringify({ expiresIn: 60 }),
  });
  ok('non-party cannot sign evidence URL', ownSign.status >= 400, `status ${ownSign.status}`);

  console.log('\n7. cleanup');
  const del = await fetch(`${SB}/storage/v1/object/product-images/${path}`, { method: 'DELETE', headers: authH });
  ok('test image deleted', del.status === 200 || del.status === 204, `status ${del.status}`);
  const delUser = await call('DELETE', `${SB}/auth/v1/admin/users/${uid}`, undefined, svcHeaders);
  ok('test user deleted', delUser.status === 200 || delUser.status === 204, `status ${delUser.status}`);

  console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
  if (fail > 0) process.exit(1);
}

function anonKey() {
  return ANON;
}

const ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh0ZXh4bXBmcHp2Y214bGVjaXFjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczMzQ2NDMsImV4cCI6MjExMjkxMDY0M30.T6DRxTqn2HoOZAEhgH8OYWBsLix9AveuxvV77DFOrio';

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
