# Payment provider setup — LAWALLI GAMING ACCOUNT SALES

The platform supports **Paystack, Flutterwave, Stripe and PayPal** with country
and currency eligibility checks. **No order is ever marked paid without the
provider confirming the transaction** — verification happens server-to-server in
Supabase Edge Functions, never in the browser.

## How a checkout flows

```
Buyer clicks "Pay & place order"
  → POST /functions/v1/create-payment        (edge fn)
      · validates provider eligibility (country/currency)
      · creates order (status: payment_processing) + payment row (pending)
      · creates the hosted checkout session at the provider
      · returns the redirect URL
  → buyer pays on the provider's hosted page
  → provider redirects to /checkout/callback?order=…&reference=…
  → POST /functions/v1/verify-payment        (edge fn)
      · re-queries the provider API (server-to-server)
      · only if the provider says SUCCESS → rpc verify_order_payment()
        → order.status = paid, wallet.pending_usd credited
  ← provider webhook also hits /functions/v1/payment-webhook (signature-verified)
      · idempotent: settles the order even if the buyer never returned
```

Seller earnings move `pending → available` only when the buyer confirms
delivery (or a dispute is resolved in the seller's favour).

## 1. Deploy the functions

```powershell
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase functions deploy create-payment
supabase functions deploy verify-payment
supabase functions deploy payment-webhook
```

## 2. Set the secrets

```powershell
# required by every function (usually auto-provided by Supabase)
supabase secrets set SITE_URL=https://lawalli.com

# Paystack (https://dashboard.paystack.com/#/settings/developers)
supabase secrets set PAYSTACK_SECRET_KEY=sk_test_...

# Flutterwave (https://dashboard.flutterwave.com/dashboard/settings/developers)
supabase secrets set FLUTTERWAVE_SECRET_KEY=FLWSECK_TEST-...

# Stripe (https://dashboard.stripe.com/apikeys)
supabase secrets set STRIPE_SECRET_KEY=sk_test_...
supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...

# PayPal (https://developer.paypal.com/dashboard/applications)
supabase secrets set PAYPAL_CLIENT_ID=...
supabase secrets set PAYPAL_CLIENT_SECRET=...
supabase secrets set PAYPAL_MODE=sandbox      # or: live
```

Never expose these values in the frontend — the browser only holds the Supabase
anon key, and all writes are guarded by RLS.

## 3. Register the webhook URLs

| Provider | Endpoint to register |
| --- | --- |
| Paystack | `https://YOUR_PROJECT.supabase.co/functions/v1/payment-webhook` (events: `charge.success`) |
| Flutterwave | same URL (events: `charge.completed`) |
| Stripe | same URL with `charge.succeeded`, `checkout.session.completed` — copy the signing secret into `STRIPE_WEBHOOK_SECRET` |
| PayPal | use IPN/Webhooks → same URL, or rely on `verify-payment` re-query |

Paystack/Flutterwave signature verification is implemented in
`payment-webhook/index.ts` (HMAC-SHA516/SHA256 over the raw body).

## 4. Configure eligibility in the admin dashboard

**Admin → Settings** and the `payment_providers` / `currencies` settings rows
(migration `0004_settings_seed.sql`) control:

- which providers are enabled
- which countries and currencies each provider serves
- supported methods (card, mobile money, bank transfer, USSD, wallet)
- test/live mode flags

The checkout automatically hides providers that don't serve the buyer's
selected country + currency, and shows the "contact support" state when none
apply.

### Default coverage

| Provider | Highlight regions | Methods |
| --- | --- | --- |
| Paystack | West/East Africa (NG, GH, CI, SL, KE, ZA…) | card, mobile money, bank transfer, USSD |
| Flutterwave | Pan-African (incl. Sierra Leone) | card, mobile money, bank transfer, USSD |
| Stripe | 190+ countries incl. SL, US, EU, APAC | international cards |
| PayPal | Global wallets | wallet, card |

## 5. Test mode checklist

- [ ] Providers set to `test_mode: true` in settings while keys are test keys
- [ ] Test card / test mobile-money flow completes → order becomes **paid**
- [ ] Killing the browser right after redirect still settles via webhook
- [ ] A forged webhook (bad signature) is rejected (401)
- [ ] Buyer confirms delivery → seller wallet moves pending → available
- [ ] Withdrawal request → admin approves → marks paid
- [ ] Dispute → refund outcome cancels seller earnings for the item

## 6. Going live

1. Swap all secrets for live keys (`PAYPAL_MODE=live`).
2. Set `test_mode: false` for each provider in **Admin → Settings**.
3. Re-register webhook URLs in the live provider dashboards.
4. Run one real low-value transaction end-to-end before announcing launch.
5. Keep provider settlement reports reconciled against **Admin → Payments**.
