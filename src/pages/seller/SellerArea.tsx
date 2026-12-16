import React, { useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  Plus,
  Receipt,
  Wallet,
  MessageCircle,
  ExternalLink,
  LogOut,
  Gauge,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import { useI18n } from '../../lib/i18n';
import { Logo } from '../../components/ui/Logo';
import { Badge } from '../../components/ui/Badge';
import SellerOverview from './SellerOverview';
import SellerListings from './SellerListings';
import ListingForm from './ListingForm';
import SellerOrders from './SellerOrders';
import SellerEarnings from './SellerEarnings';
import EFootballInventory from './EFootballInventory';
import { MessageCenter } from '../Messages';

const NAV = [
  { to: '/seller', end: true, icon: LayoutDashboard, labelKey: 'admin.overview' },
  { to: '/seller/listings', end: false, icon: Package, labelKey: 'seller.listings' },
  { to: '/seller/efootball', end: false, icon: Gauge, labelKey: 'efb.nav' },
  { to: '/seller/orders', end: false, icon: Receipt, labelKey: 'seller.orders' },
  { to: '/seller/earnings', end: false, icon: Wallet, labelKey: 'seller.earnings' },
  { to: '/seller/messages', end: false, icon: MessageCircle, labelKey: 'seller.messages' },
];

export default function SellerArea() {
  const { t } = useI18n();
  const { user, profile, signOut } = useAuth();
  const { money } = useSettings();
  const [available, setAvailable] = useState(0);

  const status = profile?.seller_status ?? 'none';

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void api.seller
      .wallet(user.id)
      .then((wallet) => {
        if (!cancelled && wallet) setAvailable(wallet.available_usd);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [user]);

  return (
    <div className="min-h-screen bg-ink-950">
      {/* ---------------------------------------------------------------- topbar */}
      <header className="sticky top-0 z-40 border-b border-ink-700 bg-ink-900/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-4">
            <Logo size="sm" />
            <Badge tone={status === 'approved' ? 'ok' : status === 'pending' ? 'warn' : 'neutral'}>
              {t('nav.seller')}
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/" className="btn-ghost hidden text-sm sm:inline-flex">
              <ExternalLink className="h-4 w-4" /> {t('nav.home')}
            </Link>
            <button
              type="button"
              className="btn-ghost text-sm"
              onClick={() => void signOut()}
              aria-label={t('auth.logout')}
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[230px_1fr]">
        {/* ------------------------------------------------------------- sidebar */}
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <nav className="flex gap-1 overflow-x-auto rounded-xl border border-ink-700 bg-ink-900/70 p-1.5 lg:flex-col lg:overflow-visible">
            {NAV.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3.5 py-2.5 text-sm font-semibold transition ${
                      isActive
                        ? 'bg-gold-500 text-ink-950'
                        : 'text-ink-300 hover:bg-ink-800 hover:text-white'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  {t(item.labelKey)}
                </NavLink>
              );
            })}
            <Link
              to="/seller/listings/new"
              className="flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3.5 py-2.5 text-sm font-semibold text-volt-300 transition hover:bg-volt-500/10 lg:mt-2"
            >
              <Plus className="h-4 w-4" />
              {t('seller.newListing')}
            </Link>
          </nav>

          <div className="mt-4 hidden rounded-xl border border-ink-700 bg-ink-900/70 p-4 lg:block">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">
              {t('seller.available')}
            </p>
            <p className="mt-1 font-display text-xl font-bold text-gold-400">{money(available)}</p>
            <Link to="/seller/earnings" className="btn-secondary mt-3 w-full text-xs">
              {t('seller.earnings')}
            </Link>
          </div>

          {status === 'pending' && (
            <p className="mt-4 rounded-xl border border-warn-500/40 bg-warn-500/10 p-3 text-xs leading-relaxed text-warn-400">
              Your seller application is under review. You can prepare listings — they go live after
              approval.
            </p>
          )}
        </aside>

        {/* --------------------------------------------------------------- main */}
        <main className="min-w-0">
          <Routes>
            <Route index element={<SellerOverview />} />
            <Route path="listings" element={<SellerListings />} />
            <Route path="listings/new" element={<ListingForm />} />
            <Route path="listings/:id/edit" element={<ListingForm />} />
            <Route path="efootball" element={<EFootballInventory />} />
            <Route path="orders" element={<SellerOrders />} />
            <Route path="earnings" element={<SellerEarnings />} />
            <Route path="messages" element={<SellerMessages />} />
            <Route path="*" element={<Navigate to="/seller" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

function SellerMessages() {
  const { t } = useI18n();
  return (
    <div>
      <h1 className="mb-4 text-xl font-bold text-white">{t('seller.messages')}</h1>
      <MessageCenter compact />
    </div>
  );
}
