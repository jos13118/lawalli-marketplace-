import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Store,
  Package,
  Receipt,
  TrendingUp,
  Percent,
  Banknote,
  Scale,
  ArrowRight,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useSettings } from '../../context/SettingsContext';
import { useI18n } from '../../lib/i18n';
import { StatCard, SectionHeading } from '../../components/ui/Widgets';
import { StatusPill } from '../../components/ui/Badge';
import { LoadingBlock, EmptyState } from '../../components/ui/Feedback';
import type { AdminOverview as Overview, Order } from '../../types';

export default function AdminOverviewPage() {
  const { t } = useI18n();
  const { money, commissionRate } = useSettings();
  const [data, setData] = useState<Overview | null>(null);
  const [recent, setRecent] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [overview, orders] = await Promise.all([
          api.admin.overview(),
          api.orders.all(),
        ]);
        if (cancelled) return;
        setData(overview);
        setRecent(orders.slice(0, 6));
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : t('common.error'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [t]);

  if (loading) return <LoadingBlock />;
  if (error || !data) {
    return (
      <EmptyState title={t('common.error')} subtitle={error ?? undefined} />
    );
  }

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-xl font-bold text-white sm:text-2xl">{t('admin.overview')}</h1>
        <p className="mt-1 text-sm text-ink-400">
          {t('admin.commission')}: {commissionRate}% — live marketplace metrics
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        <StatCard
          label={t('admin.users')}
          value={data.total_users}
          hint={`${data.total_buyers} buyers`}
          icon={<Users className="h-4 w-4" />}
        />
        <StatCard
          label={t('admin.sellers')}
          value={data.total_sellers}
          hint={`${data.pending_sellers} pending review`}
          tone={data.pending_sellers > 0 ? 'gold' : 'neutral'}
          icon={<Store className="h-4 w-4" />}
        />
        <StatCard
          label={t('admin.products')}
          value={data.total_products}
          hint={`${data.active_products} active`}
          icon={<Package className="h-4 w-4" />}
        />
        <StatCard
          label={t('admin.orders')}
          value={data.total_orders}
          hint={`${data.completed_orders} completed`}
          icon={<Receipt className="h-4 w-4" />}
        />
        <StatCard
          label={t('admin.gross')}
          value={money(data.gross_sales_usd)}
          tone="volt"
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <StatCard
          label={t('admin.revenue')}
          value={money(data.revenue_usd)}
          tone="gold"
          icon={<Percent className="h-4 w-4" />}
          hint="Commission collected"
        />
        <StatCard
          label={t('admin.withdrawals')}
          value={money(data.pending_withdrawals_usd)}
          hint={`${data.pending_withdrawals_count} pending`}
          tone={data.pending_withdrawals_count > 0 ? 'gold' : 'neutral'}
          icon={<Banknote className="h-4 w-4" />}
        />
        <StatCard
          label={t('admin.disputes')}
          value={data.open_disputes}
          hint={`${data.pending_refunds} refunds pending`}
          tone={data.open_disputes > 0 ? 'danger' : 'ok'}
          icon={<Scale className="h-4 w-4" />}
        />
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <Link to="/admin/sellers" className="card card-hover flex items-center justify-between p-4">
          <span className="text-sm font-semibold text-white">
            {data.pending_sellers} seller application(s) to review
          </span>
          <ArrowRight className="h-4 w-4 text-gold-400" />
        </Link>
        <Link to="/admin/withdrawals" className="card card-hover flex items-center justify-between p-4">
          <span className="text-sm font-semibold text-white">
            {data.pending_withdrawals_count} withdrawal(s) awaiting action
          </span>
          <ArrowRight className="h-4 w-4 text-gold-400" />
        </Link>
        <Link to="/admin/disputes" className="card card-hover flex items-center justify-between p-4">
          <span className="text-sm font-semibold text-white">
            {data.open_disputes} open dispute(s) · {data.pending_refunds} refund(s)
          </span>
          <ArrowRight className="h-4 w-4 text-gold-400" />
        </Link>
      </div>

      <section className="mt-7">
        <SectionHeading
          title="Recent orders"
          action={
            <Link to="/admin/orders" className="btn-ghost text-sm">
              {t('common.viewAll')} <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />
        {recent.length === 0 ? (
          <EmptyState title="No orders yet" subtitle="Completed checkouts will appear here." />
        ) : (
          <div className="card overflow-x-auto">
            <table className="table-app min-w-[640px]">
              <thead>
                <tr>
                  <th>{t('orders.reference')}</th>
                  <th>Buyer</th>
                  <th>{t('common.total')}</th>
                  <th>Commission</th>
                  <th>{t('common.status')}</th>
                  <th>{t('common.date')}</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((order) => (
                  <tr key={order.id}>
                    <td className="font-mono">{order.reference}</td>
                    <td>{order.buyer?.display_name ?? '—'}</td>
                    <td className="font-semibold text-white">{money(order.total_usd)}</td>
                    <td className="text-gold-400">{money(order.commission_usd)}</td>
                    <td>
                      <StatusPill status={order.status} />
                    </td>
                    <td className="text-ink-400">
                      {new Date(order.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
