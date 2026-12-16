import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Wallet,
  Clock,
  Package,
  TrendingUp,
  Plus,
  ArrowRight,
  Receipt,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import { useI18n } from '../../lib/i18n';
import { StatCard, SectionHeading } from '../../components/ui/Widgets';
import { StatusPill } from '../../components/ui/Badge';
import { EmptyState, LoadingBlock } from '../../components/ui/Feedback';
import type { Order, Product, Wallet as WalletRow } from '../../types';

export default function SellerOverview() {
  const { t } = useI18n();
  const { user, profile } = useAuth();
  const { money, commissionRate } = useSettings();

  const [wallet, setWallet] = useState<WalletRow | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Array<{ order: Order }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const [walletRow, listings, sellerOrders] = await Promise.all([
          api.seller.wallet(user.id),
          api.products.sellerProducts(user.id, true),
          api.orders.sellerOrders(user.id),
        ]);
        if (cancelled) return;
        setWallet(walletRow);
        setProducts(listings);
        setOrders(sellerOrders);
      } catch {
        /* dashboard still renders with zeros */
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const stats = useMemo(() => {
    const active = products.filter((p) => p.status === 'active').length;
    const pendingDelivery = orders.filter(({ order }) =>
      ['paid', 'in_delivery'].includes(order.status),
    ).length;
    const lifetimeSales = products.reduce((sum, p) => sum + p.sales_count, 0);
    return { active, pendingDelivery, lifetimeSales };
  }, [products, orders]);

  if (loading) return <LoadingBlock />;

  const recent = orders.slice(0, 5);

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white sm:text-2xl">{t('seller.dashboard')}</h1>
          <p className="mt-1 text-sm text-ink-400">
            {profile?.display_name || profile?.username} · {t('admin.commission')} {commissionRate}%
          </p>
        </div>
        <Link to="/seller/listings/new" className="btn-primary text-sm">
          <Plus className="h-4 w-4" /> {t('seller.newListing')}
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label={t('seller.available')}
          value={money(wallet?.available_usd ?? 0)}
          tone="ok"
          icon={<Wallet className="h-4 w-4" />}
        />
        <StatCard
          label={t('seller.pending')}
          value={money(wallet?.pending_usd ?? 0)}
          tone="gold"
          icon={<Clock className="h-4 w-4" />}
        />
        <StatCard
          label={t('seller.lifetime')}
          value={money(wallet?.lifetime_earned_usd ?? 0)}
          tone="volt"
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <StatCard
          label={t('seller.sales')}
          value={stats.lifetimeSales}
          hint={`${stats.active} active · ${stats.pendingDelivery} to deliver`}
          icon={<Package className="h-4 w-4" />}
        />
      </div>

      {profile?.seller_status !== 'approved' && (
        <div className="mt-5 rounded-xl border border-warn-500/40 bg-warn-500/10 p-4 text-sm text-warn-300">
          {profile?.seller_status === 'pending'
            ? 'Your listings are live. The store verifies you automatically after your first sale commission is paid — no manual review needed.'
            : profile?.seller_status === 'rejected'
              ? 'Your seller application was rejected. Contact support for details or re-apply.'
              : 'Complete your seller application to start trading.'}
        </div>
      )}

      <section className="mt-7">
        <SectionHeading
          title={t('seller.orders')}
          action={
            <Link to="/seller/orders" className="btn-ghost text-sm">
              {t('common.viewAll')} <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />
        {recent.length === 0 ? (
          <EmptyState
            icon={<Receipt className="h-6 w-6" />}
            title="No orders yet"
            subtitle="Orders appear here the moment a buyer pays for one of your listings."
            action={
              <Link to="/seller/listings" className="btn-secondary mt-1">
                {t('seller.listings')}
              </Link>
            }
          />
        ) : (
          <ul className="space-y-2.5">
            {recent.map(({ order }) => (
              <li key={order.id} className="card flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
                    <span className="font-mono">{order.reference}</span>
                    <StatusPill status={order.status} />
                  </p>
                  <p className="mt-1 truncate text-xs text-ink-400">
                    {order.buyer?.display_name ?? 'Buyer'} ·{' '}
                    {new Date(order.created_at).toLocaleString()}
                  </p>
                </div>
                <p className="font-display text-lg font-bold text-gold-400">
                  {money(order.total_usd)}
                </p>
                <Link to="/seller/orders" className="btn-ghost text-xs">
                  {t('common.view')}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-7">
        <SectionHeading
          title={t('seller.listings')}
          action={
            <Link to="/seller/listings" className="btn-ghost text-sm">
              {t('common.viewAll')} <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />
        {products.length === 0 ? (
          <EmptyState
            title={t('seller.noListings')}
            subtitle={t('seller.noListingsSub')}
            action={
              <Link to="/seller/listings/new" className="btn-primary mt-1">
                <Plus className="h-4 w-4" /> {t('seller.newListing')}
              </Link>
            }
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {products.slice(0, 4).map((product) => (
              <Link key={product.id} to={`/seller/listings/${product.id}/edit`} className="card card-hover flex gap-3 p-3">
                <span className="h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-ink-900">
                  {product.images?.[0] && (
                    <img src={product.images[0]} alt="" className="h-full w-full object-cover" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-1 text-sm font-semibold text-white">
                    {product.title}
                  </span>
                  <span className="mt-1 flex items-center gap-2 text-xs text-ink-400">
                    <StatusPill status={product.status} />
                    {product.sales_count} {t('product.sold')}
                  </span>
                  <span className="mt-1 block font-display text-base font-bold text-gold-400">
                    {money(product.price_usd)}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
