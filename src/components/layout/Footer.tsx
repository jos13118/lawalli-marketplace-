import React from 'react';
import { Link } from 'react-router-dom';
import { Mail, Phone, MapPin, ShieldCheck, Lock, Globe2 } from 'lucide-react';
import { Logo } from '../ui/Logo';
import { useSettings } from '../../context/SettingsContext';
import { useI18n } from '../../lib/i18n';

export function Footer() {
  const { t } = useI18n();
  const { platform } = useSettings();

  return (
    <footer className="mt-16 border-t border-ink-700 bg-ink-900/60">
      <div className="container-app grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-4">
          <Logo size="md" />
          <p className="max-w-xs text-sm leading-relaxed text-ink-400">{t('footer.tagline')}</p>
          <div className="flex flex-wrap gap-2 text-[11px]">
            <span className="chip">
              <ShieldCheck className="h-3 w-3 text-ok-400" /> Escrow
            </span>
            <span className="chip">
              <Lock className="h-3 w-3 text-volt-400" /> Secure
            </span>
            <span className="chip">
              <Globe2 className="h-3 w-3 text-gold-400" /> Worldwide
            </span>
          </div>
        </div>

        <nav aria-label={t('footer.company')}>
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-ink-300">{t('footer.company')}</h3>
          <ul className="space-y-2 text-sm text-ink-400">
            <li><Link className="hover:text-gold-400" to="/browse">{t('nav.browse')}</Link></li>
            <li><Link className="hover:text-gold-400" to="/categories">{t('nav.categories')}</Link></li>
            <li><Link className="hover:text-gold-400" to="/sell">{t('nav.sell')}</Link></li>
            <li><Link className="hover:text-gold-400" to="/help">{t('nav.help')}</Link></li>
          </ul>
        </nav>

        <nav aria-label={t('footer.support')}>
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-ink-300">{t('footer.support')}</h3>
          <ul className="space-y-2 text-sm text-ink-400">
            <li>
              <a className="inline-flex items-center gap-2 hover:text-gold-400" href={`mailto:${platform.support_email}`}>
                <Mail className="h-3.5 w-3.5" /> {platform.support_email}
              </a>
            </li>
            <li>
              <a className="inline-flex items-center gap-2 hover:text-gold-400" href={`tel:${platform.support_phone.replace(/\s/g, '')}`}>
                <Phone className="h-3.5 w-3.5" /> {platform.support_phone}
              </a>
            </li>
            <li className="inline-flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5" /> Freetown, Sierra Leone
            </li>
          </ul>
        </nav>

        <div>
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-ink-300">Payments</h3>
          <div className="flex flex-wrap gap-2 text-xs font-semibold text-ink-300">
            {['Monime', 'Mobile Money', 'Bank Transfer'].map((p) => (
              <span key={p} className="rounded-lg border border-ink-700 bg-ink-850 px-2.5 py-1.5">
                {p}
              </span>
            ))}
          </div>
          <p className="mt-4 text-xs leading-relaxed text-ink-500">
            Availability depends on your country and currency. Payment details are verified
            server-to-server — we never trust the browser.
          </p>
        </div>
      </div>

      <div className="border-t border-ink-800">
        <div className="container-app flex flex-col items-center justify-between gap-3 py-5 text-center text-xs text-ink-500 sm:flex-row sm:text-left">
          <p>
            © {new Date().getFullYear()} {platform.name}. {t('footer.rights')}
          </p>
          <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <Link className="hover:text-gold-400" to="/privacy">
              {t('footer.privacy')}
            </Link>
            <span aria-hidden="true" className="text-ink-700">
              ·
            </span>
            <Link className="hover:text-gold-400" to="/terms">
              {t('footer.terms')}
            </Link>
          </p>
          <p>{t('footer.madeIn')}</p>
        </div>
        <p className="container-app pb-6 text-center text-[11px] text-ink-600">{t('footer.notAffiliated')}</p>
      </div>
    </footer>
  );
}

export default Footer;
