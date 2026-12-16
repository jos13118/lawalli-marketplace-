import React from 'react';
import { Link } from 'react-router-dom';
import { Mail, Phone, MessageCircle, ShieldCheck, HelpCircle } from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import { useI18n } from '../lib/i18n';
import { SectionHeading } from '../components/ui/Widgets';

interface Faq {
  q: string;
  a: string;
}

const FAQ_BUY: Faq[] = [
  {
    q: 'How do I know I will not get scammed?',
    a: 'Every payment is held by the platform in escrow. The seller only receives the money after you confirm that the delivery works. Sellers are manually verified, every trade is logged, and any problem can be escalated as a dispute handled by our administrators.',
  },
  {
    q: 'How do I receive the account credentials?',
    a: 'After payment is verified, the seller releases the credentials through the protected in-app chat attached to your order. Never accept delivery outside the platform — off-platform trades are not covered by our buyer protection.',
  },
  {
    q: 'Which payment methods can I use?',
    a: 'Paystack, Flutterwave, Stripe and PayPal, covering international bank cards, mobile money and local wallets. The checkout automatically shows only the providers available in your country and currency.',
  },
  {
    q: 'What if the account stops working after purchase?',
    a: 'Every listing declares a warranty window (0–30 days). If the account fails inside the warranty period, open a dispute from the order page with screenshots — we refund or replace it.',
  },
];

const FAQ_SELL: Faq[] = [
  {
    q: 'How do I become a seller?',
    a: 'Create an account, open the Sell page and submit your application. Our administrators review every application — usually within 24 hours — to keep the marketplace clean.',
  },
  {
    q: 'How much does it cost to sell?',
    a: 'Listing is free. The platform takes a commission from each completed sale (10% by default, shown live on the Sell page). A $100 sale pays you $90.',
  },
  {
    q: 'When do I get paid?',
    a: 'Your earnings first appear as “pending” once the buyer’s payment is verified, then move to your available balance as soon as the order is completed (delivery confirmed or dispute resolved in your favour). You can then request a withdrawal of $5 or more.',
  },
  {
    q: 'Which withdrawal methods are supported?',
    a: 'Bank transfer, mobile money, PayPal and Paystack transfers. Withdrawals are reviewed and approved by the platform administrator, usually within 24–48 hours.',
  },
  {
    q: 'Can I sell accounts from any country?',
    a: 'Yes — sellers register internationally. You only need a supported payout method for your country.',
  },
];

function FaqList({ items }: { items: Faq[] }) {
  return (
    <div className="space-y-2.5">
      {items.map((item) => (
        <details key={item.q} className="card group px-4 py-3">
          <summary className="cursor-pointer list-none text-sm font-semibold text-white marker:hidden group-open:text-gold-300">
            <span className="flex items-center justify-between gap-3">
              {item.q}
              <span className="text-gold-500">＋</span>
            </span>
          </summary>
          <p className="mt-2.5 text-sm leading-relaxed text-ink-300">{item.a}</p>
        </details>
      ))}
    </div>
  );
}

export default function Help() {
  const { t } = useI18n();
  const { platform } = useSettings();

  return (
    <div className="container-app py-10">
      <SectionHeading
        title={t('nav.help')}
        subtitle="Everything you need to trade safely on Lawalli."
      />

      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-10">
          <section>
            <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-white">
              <ShieldCheck className="h-5 w-5 text-ok-400" /> For buyers
            </h2>
            <FaqList items={FAQ_BUY} />
          </section>

          <section>
            <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-white">
              <HelpCircle className="h-5 w-5 text-gold-400" /> For sellers
            </h2>
            <FaqList items={FAQ_SELL} />
          </section>

          <section className="card p-5">
            <h2 className="text-lg font-semibold text-white">Order & delivery safety rules</h2>
            <ul className="mt-3 space-y-2 text-sm text-ink-300">
              <li>• Never share passwords of your own accounts in public listings.</li>
              <li>• Credentials are exchanged only inside the protected order chat.</li>
              <li>• Never pay a seller directly outside the platform — you lose buyer protection.</li>
              <li>• Confirm delivery only after you have successfully logged in.</li>
              <li>• Open a dispute within the warranty window if something is wrong.</li>
            </ul>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to="/terms" className="btn-secondary text-sm">
                {t('footer.terms')}
              </Link>
              <Link to="/privacy" className="btn-secondary text-sm">
                {t('footer.privacy')}
              </Link>
            </div>
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-32 lg:self-start">
          <div className="card p-5">
            <h3 className="text-base font-semibold text-white">{t('footer.contact')}</h3>
            <p className="mt-1 text-sm text-ink-400">We usually reply within a few hours.</p>
            <ul className="mt-4 space-y-3 text-sm">
              <li>
                <a
                  href={`mailto:${platform.support_email}`}
                  className="flex items-center gap-2.5 text-ink-200 hover:text-gold-400"
                >
                  <Mail className="h-4 w-4 text-gold-400" /> {platform.support_email}
                </a>
              </li>
              <li>
                <a
                  href={`tel:${platform.support_phone.replace(/\s/g, '')}`}
                  className="flex items-center gap-2.5 text-ink-200 hover:text-gold-400"
                >
                  <Phone className="h-4 w-4 text-gold-400" /> {platform.support_phone}
                </a>
              </li>
              <li>
                <a
                  href={`https://wa.me/${platform.whatsapp.replace(/[^\d]/g, '')}`}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="flex items-center gap-2.5 text-ink-200 hover:text-gold-400"
                >
                  <MessageCircle className="h-4 w-4 text-ok-400" /> WhatsApp support
                </a>
              </li>
            </ul>
          </div>

          <div className="card p-5">
            <h3 className="text-base font-semibold text-white">Quick links</h3>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link to="/browse" className="text-ink-300 hover:text-gold-400">
                  {t('home.browseAll')}
                </Link>
              </li>
              <li>
                <Link to="/sell" className="text-ink-300 hover:text-gold-400">
                  {t('nav.sell')}
                </Link>
              </li>
              <li>
                <Link to="/orders" className="text-ink-300 hover:text-gold-400">
                  {t('orders.track')}
                </Link>
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
