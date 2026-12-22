import React from 'react';
import { NavLink, Navigate, Route, Routes, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Store,
  Package,
  Receipt,
  CreditCard,
  Banknote,
  Scale,
  Settings,
  Wallet,
  ExternalLink,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../lib/i18n';
import { Logo } from '../../components/ui/Logo';
import { Badge } from '../../components/ui/Badge';
import AdminOverview from './AdminOverview';
import AdminUsers from './AdminUsers';
import AdminSellers from './AdminSellers';
import AdminProducts from './AdminProducts';
import AdminOrders from './AdminOrders';
import AdminPayments from './AdminPayments';
import AdminWithdrawals from './AdminWithdrawals';
import AdminDisputes from './AdminDisputes';
import AdminSettingsPage from './AdminSettings';

const NAV = [
  { to: '/admin', end: true, icon: LayoutDashboard, labelKey: 'admin.overview' },
  { to: '/admin/users', end: false, icon: Users, labelKey: 'admin.users' },
  { to: '/admin/sellers', end: false, icon: Store, labelKey: 'admin.sellers' },
  { to: '/admin/products', end: false, icon: Package, labelKey: 'admin.products' },
  { to: '/admin/orders', end: false, icon: Receipt, labelKey: 'admin.orders' },
  { to: '/admin/payments', end: false, icon: CreditCard, labelKey: 'admin.payments' },
  // The administrator is not a seller, but the platform's 5% commission is
  // theirs: /seller/earnings shows the commission balance and takes the
  // withdrawal request (RequireSeller admits admins).
  { to: '/seller/earnings', end: false, icon: Wallet, labelKey: 'seller.earnings' },
  { to: '/admin/withdrawals', end: false, icon: Banknote, labelKey: 'admin.withdrawals' },
  { to: '/admin/disputes', end: false, icon: Scale, labelKey: 'admin.disputes' },
  { to: '/admin/settings', end: false, icon: Settings, labelKey: 'admin.settings' },
];

export default function AdminArea() {
  const { t } = useI18n();
  const { profile, signOut } = useAuth();

  return (
    <div className="min-h-screen bg-ink-950">
      <header className="sticky top-0 z-40 border-b border-ink-700 bg-ink-900/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-4">
            <Logo size="sm" />
            <Badge tone="gold">{t('admin.title')}</Badge>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden text-sm text-ink-400 sm:inline">
              {profile?.display_name || profile?.username}
            </span>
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
          </nav>
        </aside>

        <main className="min-w-0">
          <Routes>
            <Route index element={<AdminOverview />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="sellers" element={<AdminSellers />} />
            <Route path="products" element={<AdminProducts />} />
            <Route path="orders" element={<AdminOrders />} />
            <Route path="payments" element={<AdminPayments />} />
            <Route path="withdrawals" element={<AdminWithdrawals />} />
            <Route path="disputes" element={<AdminDisputes />} />
            <Route path="settings" element={<AdminSettingsPage />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}
