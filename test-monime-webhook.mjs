// Verifies Monime webhook signature handling on the deployed edge function.
const SECRET = '7wIiLozqWoZn0MYI6gZfFjCyCiIKF9EvN8h4N3K1Dn49pPEh';
const URL_ = 'https://xtexxmpfpzvcmxleciqc.supabase.co/functions/v1/payment-webhook?provider=monime';

const sign = async (secret, t, body) => {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const buf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}_${body}`));
  return Buffer.from(buf).toString('base64');
};

const body = JSON.stringify({
  event: { name: 'checkout_session.completed', id: 'evt_selftest_1' },
  data: { reference: 'SELFTEST-1' },
});

const attempt = async (label, headers) => {
  const res = await fetch(URL_, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body,
  });
  return { label, status: res.status, body: (await res.text()).slice(0, 250) };
};

const now = Math.floor(Date.now() / 1000);
const results = [];
results.push(await attempt('valid signature', { 'monime-signature': `t=${now},v1=${await sign(SECRET, now, body)}` }));
results.push(await attempt('tampered signature', { 'monime-signature': `t=${now},v1=${await sign('wrong-secret', now, body)}` }));
results.push(await attempt('expired timestamp', { 'monime-signature': `t=${now - 9999},v1=${await sign(SECRET, now - 9999, body)}` }));
results.push(await attempt('missing signature', {}));

for (const r of results) console.log(`${r.label.padEnd(22)} -> ${r.status}  ${r.body}`);
const [good, bad, stale, missing] = results;
const pass =
  good.status === 200 &&
  bad.status === 401 &&
  stale.status === 401 &&
  missing.status === 401;
console.log(`\n${pass ? 'SIGNATURE VERIFICATION: PASS' : 'SIGNATURE VERIFICATION: FAIL'}`);
process.exit(pass ? 0 : 1);
