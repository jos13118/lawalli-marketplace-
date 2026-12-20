import React from 'react';
import { useSettings } from '../context/SettingsContext';
import { useI18n } from '../lib/i18n';
import { SectionHeading } from '../components/ui/Widgets';

function H2({ children }: { children: React.ReactNode }) {
  return <h2 className="mt-8 text-lg font-semibold text-white first:mt-0">{children}</h2>;
}

function P({ children }: { children: React.ReactNode }) {
  return <p className="mt-2.5 text-sm leading-relaxed text-ink-300">{children}</p>;
}

export default function Privacy() {
  const { t } = useI18n();
  const { platform } = useSettings();

  return (
    <div className="container-app max-w-3xl py-10">
      <SectionHeading
        title={t('footer.privacy')}
        subtitle={`Last updated: ${new Date().toLocaleDateString()} — ${platform.name}`}
      />

      <article className="card p-6">
        <H2>1. Who we are</H2>
        <P>
          {platform.name}, based in Freetown, Sierra Leone, operates the Salone Gaming Marketplace. This
          policy explains what personal data we collect, why, and the choices you have.
        </P>

        <H2>2. Data we collect</H2>
        <P>
          <strong className="text-white">Account data:</strong> email address, username, display
          name, country, preferred currency and language, and — for sellers — payout details and
          business information you submit.
        </P>
        <P>
          <strong className="text-white">Trading data:</strong> listings, orders, delivery notes,
          messages exchanged through the protected chat, reviews, disputes and withdrawal requests.
        </P>
        <P>
          <strong className="text-white">Technical data:</strong> device type, browser, approximate
          location derived from your IP address, and local storage entries (currency, language,
          cart, session).
        </P>
        <P>
          <strong className="text-white">Payment data:</strong> we never store full card numbers,
          CVV or bank credentials. Transactions are processed by Paystack, Flutterwave, Stripe and
          PayPal; we receive only transaction identifiers, amounts, statuses and masked details.
        </P>

        <H2>3. How we use your data</H2>
        <P>
          To provide the marketplace (accounts, orders, escrow, messaging), verify sellers, prevent
          fraud and chargebacks, resolve disputes, calculate commissions, process withdrawals,
          send transactional notifications (order status, messages, payouts), comply with legal
          obligations, and improve the platform with aggregated analytics.
        </P>

        <H2>4. Legal bases</H2>
        <P>
          Performance of a contract (trading), legitimate interests (security, fraud prevention,
          analytics), consent (marketing messages, optional cookies) and legal obligations
          (accounting, anti-money-laundering checks).
        </P>

        <H2>5. Who we share data with</H2>
        <P>
          Payment providers (to execute and verify transactions), hosting and infrastructure
          providers (Supabase, cloud CDN), and authorities where required by law. Your email
          address and payout details are never shown publicly: other users only see your display
          name, username, avatar, country and public ratings. Game credentials are delivered
          privately inside the order chat and are never published.
        </P>

        <H2>6. International transfers</H2>
        <P>
          Our platform serves users worldwide and data may be processed in countries other than
          Sierra Leone, including where our infrastructure providers operate. We apply appropriate
          safeguards for such transfers.
        </P>

        <H2>7. Retention</H2>
        <P>
          Account and transaction records are retained for as long as your account is active and
          thereafter as required by accounting and anti-fraud rules (typically up to 7 years).
          Messages are retained to resolve disputes. You may request deletion of your account at
          any time, subject to legal retention requirements.
        </P>

        <H2>8. Your rights</H2>
        <P>
          Depending on your jurisdiction you may request access, correction, deletion, restriction
          or portability of your data, object to processing, and withdraw consent. You can also
          complain to your local data-protection authority. To exercise any right, contact{' '}
          {platform.support_email}.
        </P>

        <H2>9. Security</H2>
        <P>
          We use encrypted connections (HTTPS), hashed passwords, role-based permissions, row-level
          database security, server-side payment verification, rate limiting and audit logging.
          No system is perfectly secure — never share your password and report suspicious activity
          immediately.
        </P>

        <H2>10. Children</H2>
        <P>
          The platform is not directed to children under 13, and we do not knowingly collect their
          data.
        </P>

        <H2>11. Cookies</H2>
        <P>
          We use strictly necessary local storage and cookies for authentication, cart contents,
          currency and language preferences. Analytics and marketing cookies are only used with
          your consent where required.
        </P>

        <H2>12. Contact</H2>
        <P>
          Privacy questions: {platform.support_email} · {platform.support_phone} · {platform.name},
          Freetown, Sierra Leone.
        </P>
      </article>
    </div>
  );
}
