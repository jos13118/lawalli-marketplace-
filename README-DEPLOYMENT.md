# LAWALLI GAMING ACCOUNT SALES — Deployment Guide

Deployment guide for **LAWALLI GAMING ACCOUNT SALES** (tagline: *BUY • SELL • TRADE • WORLDWIDE*), an international multi-vendor gaming-account marketplace built with **React 18 + TypeScript + Vite 5 + Tailwind CSS** and **react-router-dom v6**, backed by **Supabase** (database + Edge Functions) and deployed on **Vercel**.

> **Note:** This is a setup guide only. Nothing in this document claims the site is currently live.

---

## 1. Prerequisites

| Tool | Purpose |
| --- | --- |
| Node.js 18+ (20 LTS recommended) | Build and dev server |
| npm (bundled with Node) | Package installation — on Windows use `npm.cmd` |
| Git | Source control / Vercel GitHub integration |
| Supabase CLI (`supabase`) | Running migrations and deploying Edge Functions |
| A Supabase account | Database, auth, Edge Functions ([supabase.com](https://supabase.com)) |
| A Vercel account | Hosting ([vercel.com](https://vercel.com)) |
| Payment provider accounts | Paystack, Stripe, PayPal, Flutterwave — as needed |

---

## 2. Local development

```powershell
# from the project root (lawalli-marketplace/)
npm.cmd install
copy .env.example .env      # PowerShell; use `cp .env.example .env` on bash
# fill in .env values (see section 3)
npm.cmd run dev             # Vite dev server, http://localhost:5173
```

Other scripts:

| Script | Command | What it does |
| --- | --- | --- |
| Dev | `npm.cmd run dev` | Starts Vite with HMR |
| Build | `npm.cmd run build` | Type-checks (`tsc -b`) then produces `dist/` |
| Preview | `npm.cmd run preview` | Serves the built `dist/` locally |
| Typecheck | `npm.cmd run typecheck` | `tsc --noEmit` only |

Production build:

```powershell
npm.cmd run build
```

---

## 3. Environment variables

Copy `.env.example` to `.env` locally and add the same keys in **Vercel → Project → Settings → Environment Variables**.

### Public (browser-exposed — prefixed `VITE_`)

| Variable | Where to obtain | Value |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Supabase Dashboard → Project Settings → API → Project URL | *(empty)* |
| `VITE_SUPABASE_ANON_KEY` | Supabase Dashboard → Project Settings → API → `anon public` key | *(empty)* |
| `VITE_SITE_URL` | Your canonical production URL (placeholder: `https://salone-marketplace.vercel.app`) | *(empty)* |
| `VITE_PAYSTACK_PUBLIC_KEY` | Paystack Dashboard → Settings → API Keys → Public key | *(empty)* |
| `VITE_STRIPE_PUBLISHABLE_KEY` | Stripe Dashboard → Developers → API keys → Publishable key | *(empty)* |
| `VITE_PAYPAL_CLIENT_ID` | PayPal Developer Dashboard → Apps & Credentials → Client ID | *(empty)* |
| `VITE_FLUTTERWAVE_PUBLIC_KEY` | Flutterwave Dashboard → Settings → API Keys → Public key | *(empty)* |

### Server only — Vercel/Supabase Edge Function secrets, never expose to the browser

| Variable | Where to obtain | Value |
| --- | --- | --- |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Dashboard → Project Settings → API → `service_role` key | *(empty)* |
| `PAYSTACK_SECRET_KEY` | Paystack Dashboard → Settings → API Keys → Secret key | *(empty)* |
| `STRIPE_SECRET_KEY` | Stripe Dashboard → Developers → API keys → Secret key | *(empty)* |
| `PAYPAL_CLIENT_SECRET` | PayPal Developer Dashboard → Apps & Credentials → Secret | *(empty)* |
| `FLUTTERWAVE_SECRET_KEY` | Flutterwave Dashboard → Settings → API Keys → Secret key | *(empty)* |
| `WEBHOOK_SECRET` | Payment provider webhook/signature secret (per provider) | *(empty)* |

Never commit a filled-in `.env`, and never prefix server secrets with `VITE_`.

---

## 4. Supabase setup

Project ref for this project: **`xtexxmpfpzvcmxleciqc`**.

1. **Create a project** at [supabase.com](https://supabase.com) → New project (note the database password you set).
2. **Log in the CLI** and link it:

   ```powershell
   supabase login
   supabase link --project-ref xtexxmpfpzvcmxleciqc
   ```

3. **Apply the database migrations** (`supabase/migrations/*.sql`, `0001`–`0010`):

   ```powershell
   supabase db push
   ```

4. **Deploy the three Edge Functions** (`supabase/functions/create-payment`, `supabase/functions/verify-payment`, `supabase/functions/payment-webhook`):

   ```powershell
   supabase functions deploy create-payment   --no-verify-jwt --project-ref xtexxmpfpzvcmxleciqc
   supabase functions deploy verify-payment   --no-verify-jwt --project-ref xtexxmpfpzvcmxleciqc
   supabase functions deploy payment-webhook  --no-verify-jwt --project-ref xtexxmpfpzvcmxleciqc
   ```

   (`--no-verify-jwt` is required for webhook-style entry points; keep it consistent across all three.)

5. **Set the server-side secrets** used by those functions:

   ```powershell
   supabase secrets set SUPABASE_SERVICE_ROLE_KEY= PAYSTACK_SECRET_KEY= STRIPE_SECRET_KEY= PAYPAL_CLIENT_SECRET= FLUTTERWAVE_SECRET_KEY= WEBHOOK_SECRET= --project-ref xtexxmpfpzvcmxleciqc
   ```

   Fill in real values at run time — never commit them.

---

## 5. GitHub connection

1. Create a repository for the project and push:

   ```powershell
   git init
   git add .
   git commit -m "Initial commit"
   git remote add origin https://github.com/<you>/<repo>.git
   git push -u origin main
   ```

2. Make sure `.env` is git-ignored (`.env.example` is the committed template) and that `node_modules/` and `dist/` are ignored.
3. Keep migrations in `supabase/migrations/` and functions in `supabase/functions/` committed — Vercel does not run them, but they are the source of truth for the database.

---

## 6. Vercel connection

1. Go to [vercel.com/new](https://vercel.com/new) → **Import** the GitHub repository.
2. Set **Framework Preset = Vite** (Vercel detects it automatically; build command `npm run build`, output directory `dist`, install command `npm install`).
3. Under **Environment Variables**, add every key from section 3 (both public and server-only — server-only ones are used by future Vercel functions/Edge middleware; keep them out of any client bundle).
4. Click **Deploy**. The SPA rewrite in `vercel.json` (`/((?!api/).*) → /index.html`) makes react-router deep links work on refresh; `/assets/*` are cached immutable for 1 year, while `index.html`, `/sitemap.xml` and `/robots.txt` are `no-cache`.
5. Redeploy whenever environment variables change (Vercel bakes `VITE_*` vars in at build time).

---

## 7. Custom domain + HTTPS

1. In Vercel: **Project → Settings → Domains → Add** → enter your domain (e.g. `salone-marketplace.vercel.app` is the placeholder; add your real domain here).
2. At your DNS registrar, add the record Vercel shows (typically an `A` record pointing to Vercel's apex IP, or a `CNAME` for `www` to `cname.vercel-dns.com`).
3. Wait for Vercel to detect the DNS record — **HTTPS is provisioned automatically** (managed Let's Encrypt certificates, auto-renewal).
4. Set the production domain as the project's primary domain so all other hosts redirect to it.
5. After the domain is live, replace the placeholder URL `https://salone-marketplace.vercel.app` everywhere it appears:
   - `public/robots.txt` (`Sitemap:` line)
   - `public/sitemap.xml` (all `<loc>` entries)
   - `index.html` (canonical, `og:url`, `og:image`, `twitter:image`, JSON-LD)
   - `.env` / Vercel env var `VITE_SITE_URL`
6. Submit `https://<your-domain>/sitemap.xml` in **Google Search Console** and replace the `google-site-verification` placeholder (`__GSC_TOKEN__`) in `index.html` with your real token.

---

## 8. Security notes

- **`SUPABASE_SERVICE_ROLE_KEY` and all payment `*_SECRET_KEY` / `*_CLIENT_SECRET` / `WEBHOOK_SECRET` values must only ever live in server-side environment variables** (Vercel project env vars and/or `supabase secrets set`). They must never appear in the browser bundle, in `VITE_*` variables, in client-side code, or in the repository.
- Anything prefixed `VITE_` is inlined into the JavaScript shipped to every visitor — treat those as public. Only the Supabase **anon** key belongs there, guarded by Row Level Security (see `supabase/migrations/0002_rls_policies.sql`).
- Rotate keys immediately if a secret is ever committed or shared.
- Keep `.env` out of git; commit only `.env.example` with empty placeholders.
