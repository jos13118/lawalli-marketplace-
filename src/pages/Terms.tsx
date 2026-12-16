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

export default function Terms() {
  const { t } = useI18n();
  const { platform, commissionRate } = useSettings();

  return (
    <div className="container-app max-w-3xl py-10">
      <SectionHeading
        title={t('footer.terms')}
        subtitle={`Last updated: ${new Date().toLocaleDateString()} — ${platform.name}`}
      />

      <article className="card p-6">
        <H2>1. About this platform</H2>
        <P>
          {platform.name} (“Lawalli”, “we”, “us”) is an international multi-vendor marketplace
          operated from Sierra Leone, West Africa, enabling registered sellers to offer gaming
          accounts and digital gaming products to buyers worldwide. By creating an account or using
          the platform you agree to these Terms.
        </P>

        <H2>2. Accounts & eligibility</H2>
        <P>
          You must be at least 18 years old (or the age of majority in your country) to trade. You
          are responsible for keeping your credentials confidential and for all activity under your
          account. One person may hold a single buyer account; sellers may be required to complete
          identity verification before trading.
        </P>

        <H2>3. The marketplace role, escrow and delivery</H2>
        <P>
          Lawalli is a marketplace, not a party to the underlying sale. Payments made through the
          platform are held until the buyer confirms delivery (“escrow”). Seller earnings are
          released only when (a) the payment has been verified with the payment provider and
          (b) the delivery is confirmed by the buyer or accepted through dispute resolution.
        </P>
        <P>
          Delivery happens exclusively through the protected order chat. Credentials shared outside
          the platform are not covered by buyer protection. Buyers must confirm delivery only after
          successfully accessing the purchased item.
        </P>

        <H2>4. Commissions & payouts</H2>
        <P>
          The platform charges a commission of {commissionRate}% on the sale price of each completed
          order (unless a different rate is agreed in writing). Example: a $100 sale yields $10 in
          platform commission and $90 in seller earnings. Payment-provider fees may be deducted as
          displayed at checkout. Withdrawals of $5 or more are processed after administrator review.
        </P>

        <H2>5. Prohibited items & conduct</H2>
        <P>
          You may not list or trade: stolen or hijacked accounts, accounts obtained through fraud,
          items that infringe third-party rights, or anything that violates a game publisher’s
          terms. Money-laundering, chargeback fraud, off-platform payment diversion, scraping,
          harassment and circumvention of our fees are prohibited and may result in immediate
          suspension and forfeiture of pending earnings.
        </P>

        <H2>6. Refunds, warranties & disputes</H2>
        <P>
          Each listing states a warranty period. If the item materially differs from its listing or
          fails within the warranty window, the buyer may open a dispute. Our administrators may
          order a full or partial refund, release of payment, or closure of the dispute. Refunds are
          returned through the original payment method and may take 5–14 business days depending on
          the provider.
        </P>

        <H2>7. Seller obligations</H2>
        <P>
          Sellers must deliver within the stated timeframe, provide accurate listings, respond to
          buyers professionally and maintain sufficient stock. Repeated non-delivery, misdescribed
          items or negative dispute outcomes may lead to suspension.
        </P>

        <H2>8. Liability</H2>
        <P>
          To the maximum extent permitted by law, Lawalli is not liable for indirect or
          consequential losses, lost game progress, publisher-side bans, or disputes between users,
          except where caused by our own gross negligence. Our total liability is limited to the
          commissions collected on the order in question. Nothing in these Terms limits liability
          that cannot be limited by law.
        </P>

        <H2>9. Intellectual property</H2>
        <P>
          The Lawalli name, logo, layout and content are the property of {platform.name}. Game
          titles, trademarks and assets remain the property of their respective publishers; we are
          not affiliated with, endorsed by or sponsored by any game publisher.
        </P>

        <H2>10. Governing law</H2>
        <P>
          These Terms are governed by the laws of Sierra Leone, and the courts of Freetown have
          exclusive jurisdiction, without prejudice to mandatory consumer protections in your country
          of residence.
        </P>

        <H2>11. Changes & contact</H2>
        <P>
          We may update these Terms; material changes will be announced on the platform. Questions:
          {platform.support_email} · {platform.support_phone}.
        </P>
      </article>
    </div>
  );
}
