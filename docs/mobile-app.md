# Phase 2 — React Native + Expo mobile apps (iOS / Android)

The website (Phase 1) and the future apps share **one backend**: the same
Supabase project, same Edge Functions, same commission and escrow rules. Nothing
needs to be rebuilt — the apps are alternative clients.

## Why Expo

- One TypeScript codebase for iOS + Android
- Expo EAS Build/Submit handles signing and store uploads
- Easy push notifications (order status, messages, disputes)
- The existing `src/lib/api.ts` data layer is plain TypeScript with no DOM
  dependencies, so it can be lifted into the app nearly unchanged

## Recommended structure (when Phase 2 starts)

```
lawalli-marketplace/
  apps/
    mobile/                 # Expo app (new)
      app/                  # expo-router screens
      src/
        lib/                # re-export ../../src/lib (api, i18n, payments)
        components/         # RN versions of UI primitives
  src/                      # shared web app (Phase 1 — unchanged)
```

- **Routing:** expo-router with route names mirroring the web
  (`/browse`, `/product/[slug]`, `/orders/[id]`, `/seller`, `/admin`).
- **Auth:** `@supabase/supabase-js` auth with `expo-secure-store` for the
  session, and deep links for password reset / payment callbacks.
- **Payments:** keep the same server-side flow. The mobile app opens the
  provider's hosted checkout in `expo-web-browser`; the return URL
  (`lawalli://checkout/callback`) then calls the same `verify-payment`
  function. Never put provider keys in the app binary.
- **State:** reuse the context logic (Auth, Settings, Cart, Toast) with minor
  adaptations, or migrate to Zustand for smaller bundles.
- **i18n / currencies:** `src/lib/i18n.tsx` and `src/lib/currencies.ts` are
  framework-agnostic and port directly.

## What must exist before Phase 2

- [ ] Phase 1 launched and stable on a real domain (HTTPS)
- [ ] Supabase backend live with all migrations + RLS verified
- [ ] Payments working end-to-end in production (at least one African provider
      + Stripe/PayPal)
- [ ] Decision on store accounts (Apple Developer Program $99/yr, Google Play
      $25 one-time) and store listing assets
- [ ] Push notification service (Expo Notifications + Supabase webhook or
      edge function to send)

## Store-readiness notes

- Game-account trading can face store scrutiny: prepare clear content policy,
  terms of service links and age rating answers. Keep the "not affiliated with
  any game publisher" disclaimer visible.
- Screenshot sets per language (en/fr/pt) and per store category.
- Privacy policy URL (already written in `src/pages/Privacy.tsx`) must be live
  before submission.
