# Deployment guide — LAWALLI GAMING ACCOUNT SALES

Covers HTTPS, domain, SEO and hosting for the Phase-1 website.

## 1. Build

```powershell
$env:Path = [System.Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [System.Environment]::GetEnvironmentVariable('Path','User')
npm.cmd install
npm.cmd run build     # type-checks then emits dist/
npm.cmd run preview   # optional local smoke test of the production bundle
```

> PowerShell blocks `npm.ps1` by execution policy — always use `npm.cmd` or
> refresh your PATH first.

## 2. Environment variables

Create `.env` from `.env.example` **before building for production**:

| Variable | Purpose |
| --- | --- |
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Public anon key (safe for the browser; RLS protects data) |
| `VITE_DEFAULT_CURRENCY` | Optional display currency (default `USD`) |

**Never** put provider secret keys in `VITE_*` variables — anything prefixed
`VITE_` is embedded in the JS bundle. Secrets live in Supabase Edge Function
secrets (see `payments.md`).

## 3. Hosting (static SPA)

The app is a fully static SPA — any static host works:

### Vercel / Netlify / Cloudflare Pages

- **Build command:** `npm run build`
- **Output directory:** `dist`
- **SPA rewrite:** all routes → `/index.html` (all three platforms detect
  `index.html` SPAs automatically, but verify that `/seller`, `/admin`,
  `/product/xyz` deep links resolve)

### nginx

```nginx
server {
  listen 443 ssl http2;
  server_name lawalli.com;
  root /var/www/lawalli/dist;
  index index.html;

  ssl_certificate     /etc/letsencrypt/live/lawalli.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/lawalli.com/privkey.pem;

  # security headers
  add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
  add_header X-Content-Type-Options nosniff always;
  add_header X-Frame-Options DENY always;
  add_header Referrer-Policy strict-origin-when-cross-origin always;

  # hashed assets: cache forever
  location /assets/ {
    expires 1y;
    add_header Cache-Control "public, immutable";
  }

  # SPA fallback
  location / {
    try_files $uri $uri/ /index.html;
  }
}
```

## 4. HTTPS & domain

1. Point the domain's `A`/`CNAME` records at your host.
2. Enable HTTPS (Let's Encrypt, or the platform's automatic certificates).
   The Supabase client, auth redirects and payment callbacks all require HTTPS
   in production.
3. In **Supabase → Authentication → URL Configuration** set:
   - Site URL: `https://lawalli.com`
   - Redirect URLs: `https://lawalli.com/*`
4. In each payment provider's dashboard, whitelist:
   - Paystack/Flutterwave callback: `https://lawalli.com/checkout/callback`
   - PayPal return: `https://lawalli.com/checkout/callback`
   - Stripe success/cancel: `https://lawalli.com/checkout/callback`

## 5. SEO checklist

Already implemented in `index.html`:

- [x] Unique `<title>` and meta description
- [x] Open Graph + Twitter card tags (og-image at `/og-image.svg`)
- [x] JSON-LD `WebSite` / `Organization` structured data
- [x] Semantic HTML (`header`, `main`, `nav`, `article`), one `h1` per page
- [x] `robots.txt` + `sitemap.xml` — **generate after launch** (the sitemap is
      static; regenerate whenever routes change)
- [x] Canonical URL — update `<link rel="canonical">` to the real domain

Post-launch:

- [ ] Submit `https://lawalli.com/sitemap.xml` to Google Search Console
- [ ] Verify the property with the DNS TXT record
- [ ] Add Plausible/Umami analytics (privacy-friendly, no cookie banner needed)
- [ ] Create social preview cards per major category
- [ ] Register the Google Business Profile / social accounts for the brand

## 6. Supabase production checklist

- [ ] All four migrations applied in order
- [ ] RLS enabled (migration 0002) — verify with a test user that foreign
      tables are unreadable
- [ ] Edge functions deployed and secrets set (`payments.md`)
- [ ] Webhook URL registered with each provider
- [ ] First admin created (first registration with `role=admin`, or SQL update)
- [ ] Commission rate confirmed (Settings → 10% default)
- [ ] Database backups enabled (project settings → PITR on paid tiers)

## 7. Monitoring & maintenance

- **Supabase → Logs:** function logs for `create-payment` / `verify-payment` / `payment-webhook`
- **Provider dashboards:** reconcile settlements daily during launch
- **Admin dashboard:** disputes, pending withdrawals and refund queue reviewed
  every 24–48 h
- **Backups:** export the database weekly until automated PITR is confirmed
