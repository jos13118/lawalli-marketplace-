// One-off: remove e2e residue (failed-run listings, test users, test orders).
const REF = 'xtexxmpfpzvcmxleciqc';
const PAT = process.env.SUPABASE_ACCESS_TOKEN ?? '';
const MGMT = `https://api.supabase.com/v1/projects/${REF}`;

async function q(sql) {
  const r = await fetch(`${MGMT}/database/query`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${PAT}` },
    body: JSON.stringify({ query: sql }),
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`${r.status}: ${t.slice(0, 600)}`);
  return JSON.parse(t);
}

const statements = [
  `delete from product_credentials where product_id in (select id from products where slug like 'e2e-cred-%')`,
  `delete from orders where reference like 'LWL-CRED-%'`,
  `delete from audit_logs where entity_id in (select id::text from products where slug like 'e2e-cred-%')`,
  `update products set has_credentials = false where slug like 'e2e-cred-%'`,
  `delete from products where slug like 'e2e-cred-%'`,
  `delete from notifications where title like '%E2E%' or body like '%LWL-CRED-%'`,
  `select (select count(*) from products where slug like 'e2e-cred-%') as products_left,
          (select count(*) from product_credentials) as credential_rows,
          (select count(*) from auth.users where email like '%@lawalli.test') as test_users,
          (select count(*) from orders where reference like 'LWL-CRED-%') as test_orders`,
];

for (const s of statements) {
  try {
    const out = await q(s);
    console.log('OK  ', s.slice(0, 70), '->', JSON.stringify(out));
  } catch (e) {
    console.log('FAIL', s.slice(0, 70), '->', e.message);
  }
}

// leftover auth users from failed runs
try {
  const users = await q(`select id, email from auth.users where email like '%@lawalli.test'`);
  const keys = await (await fetch(`${MGMT}/api-keys`, { headers: { Authorization: `Bearer ${PAT}` } })).json();
  const service = keys.find((k) => k.id === 'service_role').api_key;
  for (const u of users) {
    const r = await fetch(`https://${REF}.supabase.co/auth/v1/admin/users/${u.id}`, {
      method: 'DELETE',
      headers: { apikey: service, Authorization: `Bearer ${service}` },
    });
    console.log(r.ok ? 'OK  ' : 'FAIL', 'deleted user', u.email, r.status);
  }
  console.log('test users removed:', users.length);
} catch (e) {
  console.log('FAIL users ->', e.message);
}
