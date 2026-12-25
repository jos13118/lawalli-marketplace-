import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { api } from '../../lib/api';
import { Logo } from '../../components/ui/Logo';

/**
 * Landing page for Supabase Auth email links (confirmation + recovery).
 *
 * GoTrue appends the token to the URL and redirects here:
 *   • implicit flow (our default) → `#access_token=…&refresh_token=…&type=signup`
 *   • PKCE flow                   → `?code=…` (exchanged explicitly below)
 *   • failures                    → `#error=…&error_code=…&error_description=…`
 *
 * `supabase.ts` already sets `detectSessionInUrl: true`, so the hash token is
 * parsed by supabase-js as soon as the module loads; we only wait for that
 * session to materialise, work out where the user belongs, and send them there.
 *
 * Nothing here is browser-specific, so the same flow works on mobile and
 * desktop — including in-app email browsers that open the link in a new tab.
 */

type Phase = 'working' | 'error' | 'done';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Reads a param from the query string first, then the hash fragment. */
function readParam(name: string): string | null {
  const fromQuery = new URLSearchParams(window.location.search).get(name);
  if (fromQuery) return fromQuery;

  const hash = window.location.hash.replace(/^#/, '');
  if (!hash) return null;
  return new URLSearchParams(hash).get(name);
}

/** Removes tokens/errors from the address bar once they've been consumed. */
function stripUrl(): void {
  try {
    window.history.replaceState({}, document.title, window.location.pathname);
  } catch {
    // Some in-app browsers forbid history writes — harmless, skip it.
  }
}

export default function AuthCallback() {
  const navigate = useNavigate();
  const [phase, setPhase] = useState<Phase>('working');
  const [message, setMessage] = useState<string>('');

  useEffect(() => {
    // React 18 StrictMode runs mount → cleanup → mount in development. A
    // "run only once" ref is a trap here: the first run gets cancelled by its
    // own cleanup, then the second mount sees the ref already set and returns
    // without doing anything — leaving this page stuck on "Confirming your
    // email…" forever (production only looked fine because StrictMode's
    // double-invoke is dev-only). So give every mount its own run instead and
    // let the cancelled one bail out at its next checkpoint.
    let cancelled = false;

    const fail = (text: string) => {
      if (cancelled) return;
      stripUrl();
      setMessage(text);
      setPhase('error');
    };

    const run = async () => {
      if (!isSupabaseConfigured) {
        fail('Authentication is not configured for this environment.');
        return;
      }

      // 1. Provider-reported failure (expired / already-used / revoked link).
      const error = readParam('error');
      if (error) {
        const description = readParam('error_description') ?? readParam('error_code') ?? error;
        fail(
          description.includes('expired')
            ? 'This email link has expired or was already used. Request a new one below.'
            : description,
        );
        return;
      }

      // 2. PKCE: exchange the one-time code for a session.
      const code = readParam('code');
      if (code) {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeError) {
          fail(exchangeError.message);
          return;
        }
      }

      // 3. Wait for supabase-js to finish parsing the implicit-flow hash token.
      let userId: string | null = null;
      for (let i = 0; i < 24 && !cancelled; i += 1) {
        const { data } = await supabase.auth.getSession();
        if (data.session?.user) {
          userId = data.session.user.id;
          break;
        }
        await sleep(250);
      }
      if (cancelled) return;

      if (!userId) {
        fail('We could not confirm your email. The link may have expired — try requesting a new one.');
        return;
      }

      // 4. The profile row decides where this person belongs. It is written by
      //    a DB trigger at signup, but give it a moment in case we beat it.
      let role: string | null = null;
      for (let i = 0; i < 8 && !cancelled && !role; i += 1) {
        const profile = await api.profile.get(userId).catch(() => null);
        if (profile) role = profile.role ?? 'buyer';
        else await sleep(250);
      }
      if (cancelled) return;

      stripUrl();
      setPhase('done');

      await sleep(500);
      if (cancelled) return;

      const destination = role === 'admin' ? '/admin' : role === 'seller' ? '/sell' : '/';
      navigate(destination, { replace: true });
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  return (
    <div className="container-app flex justify-center py-16">
      <div className="card w-full max-w-md p-7 text-center">
        <Logo size="lg" showText={false} />

        {phase === 'working' && (
          <>
            <Loader2 className="mx-auto mt-5 h-10 w-10 animate-spin text-gold-400" />
            <h1 className="mt-4 text-xl font-bold text-white">Confirming your email…</h1>
            <p className="mt-2 text-sm text-ink-400">Hang tight — this only takes a moment.</p>
          </>
        )}

        {phase === 'done' && (
          <>
            <CheckCircle2 className="mx-auto mt-5 h-10 w-10 text-ok-400" />
            <h1 className="mt-4 text-xl font-bold text-white">Email confirmed</h1>
            <p className="mt-2 text-sm text-ink-400">Taking you to your account…</p>
          </>
        )}

        {phase === 'error' && (
          <>
            <AlertTriangle className="mx-auto mt-5 h-10 w-10 text-danger-400" />
            <h1 className="mt-4 text-xl font-bold text-white">Confirmation failed</h1>
            <p className="mt-2 text-sm text-ink-300">{message}</p>
            <div className="mt-5 flex flex-col gap-2">
              <Link to="/register" className="btn-primary w-full py-2.5">
                Request a new link
              </Link>
              <Link to="/login" className="w-full rounded-xl border border-ink-700 py-2.5 text-sm text-ink-300 hover:border-ink-600 hover:text-ink-100">
                Back to log in
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
