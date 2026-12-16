# LAWALLI GAMING ACCOUNT SALES

**BUY • SELL • TRADE • WORLDWIDE**

An international multi-vendor marketplace for buying, selling and trading gaming
accounts, coins and items — built in Sierra Leone, serving the world.

- **Stack:** React 18 · TypeScript (strict) · Tailwind CSS 3 · Vite · Supabase (Postgres + RLS + Edge Functions)
- **Payments:** Paystack · Flutterwave · Stripe · PayPal (server-side verified only)
- **Languages:** English · Français · Português — **Currencies:** USD, GBP, EUR, NGN, GHS, SLE + 7 more
- **Categories (8):** eFootball · EA SPORTS FC · PUBG Mobile · Free Fire · Mobile Legends · Roblox · Other gaming accounts · Gaming coins & items

---

## Quick start (demo mode — zero configuration)

```powershell
cd lawalli-marketplace
npm install
npm run dev        # http://localhost:5173
```

With no `.env` file the app runs against a **bundled demo backend** (localStorage):
full marketplace, orders, escrow simulation, messaging, seller and admin
dashboards — all working immediately.

### Demo accounts

| Role   | Email               | Password   |
| ------ | ------------------- | ---------- |
| Buyer  | `buyer@lawalli.demo`  | `demo1234` |
| Seller | `kingmaker@lawalli.demo` | `demo1234` |
| Admin  | `admin@lawalli.com`   | `admin1234` |

Any other email/password also works in demo mode.

---

## Connecting the real backend (Supabase)

1. Create a project at [supabase.com](https://supabase.com).
2. Copy `.env.example` → `.env` and fill in:
   ```env
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```
3. Apply the SQL migrations in order (SQL Editor or CLI):
   - `supabase/migrations/0001_initial_schema.sql` — tables, enums
   - `supabase/migrations/0002_rls_policies.sql` — row-level security
   - `supabase/migrations/0003_functions_triggers.sql` — commissions, escrow, orders, withdrawals, disputes, admin RPCs
   - `supabase/migrations/0004_settings_seed.sql` — 10% commission, 13 currencies, 4 payment providers, 8 categories
4. Deploy the Edge Functions (see `docs/payments.md`):
   ```powershell
   supabase functions deploy create-payment verify-payment payment-webhook
   supabase secrets set PAYSTACK_SECRET_KEY=... FLUTTERWAVE_SECRET_KEY=... STRIPE_SECRET_KEY=... PAYPAL_SECRET=...
   ```
5. Create the first admin: register with role *admin* **while the profiles table
   is empty** (first-ever registration only), or promote later with SQL:
   ```sql
   update profiles set role = 'admin' where username = 'yourname';
   ```
6. `npm run build` → deploy `dist/` to any static host (Vercel, Netlify, Cloudflare Pages, nginx).

Full guides: [`docs/deployment.md`](docs/deployment.md) · [`docs/payments.md`](docs/payments.md) · [`docs/mobile-app.md`](docs/mobile-app.md)

---

## Architecture

```
src/
  lib/          supabase client, unified api.* data layer, i18n (en/fr/pt),
                currencies, countries, payment provider eligibility, demo backend
  context/      Auth, Settings (money/currency/commission), Cart, Toast
  components/   ui primitives, product cards, layout chrome, reusable MessageCenter
  pages/        storefront (Home, Browse, Categories, Product, Seller, Sell, Help…),
                buyer account (Cart, Checkout, Orders, Messages, Account),
                seller/  dashboard (listings, orders, earnings, messages),
                admin/   dashboard (users, sellers, products, orders, payments,
                         withdrawals, disputes, settings)
supabase/
  migrations/   schema, RLS, business logic (single source of truth for money)
  functions/    create-payment · verify-payment · payment-webhook
```

**Key rules enforced server-side (SQL + Edge Functions):**

- An order is **never** marked paid without the payment provider confirming the
  transaction (webhook **and** server-to-server re-query).
- Seller earnings are **pending** after payment and only become **available**
  after verified delivery (buyer confirmation or dispute resolution).
- Commission (default 10%, admin-configurable 0–50%) is snapshotted per order
  item: a $100 sale → $10 platform revenue → $90 seller earnings.
- Profile privilege fields (role, seller_status, ratings) are protected by
  triggers; RLS restricts every table to the correct roles.
- Emails, payout details and game credentials are never exposed publicly.

## Scripts

| Command            | Purpose                       |
| ------------------ | ----------------------------- |
| `npm run dev`      | Dev server with HMR           |
| `npm run build`    | Type-check + production build |
| `npm run preview`  | Serve the production build    |

## Branding

- Logo: `public/logo.svg` (SVG mark also embedded in `src/components/ui/Logo.tsx`)
- Theme: ink/black + gold (`#F2A900`) + volt/cyan accent — see `tailwind.config.js`
- Not affiliated with, endorsed by or sponsored by any game publisher.

## Roadmap

- **Phase 1 (this repo):** website + backend + admin dashboard ✅
- **Phase 2:** React Native + Expo apps (iOS/Android) reusing the same
  Supabase backend — see `docs/mobile-app.md`
