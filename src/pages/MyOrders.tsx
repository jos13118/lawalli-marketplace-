import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Package, ArrowRight, KeyRound } from 'lucide-react';
import { api } from '../lib/api';
import { useSettings } from '../context/SettingsContext';
import { useI18n } from '../lib/i18n';
import { EmptyState, LoadingBlock } from '../components/ui/Feedback';
import { StatusPill } from '../components/ui/Badge';
import { Tabs } from '../components/ui/Widgets';
import { DeliveryModal } from '../components/account/DeliveryModal';
import type { Order } from '../types';

const GROUPS: Record<string, Order['status'][]> = {
  all: [],
  active: ['pending_payment', 'payment_processing', 'paid', 'in_delivery', 'delivered', 'disputed'],
  completed: ['completed'],
  closed: ['cancelled', 'refunded'],
};

const PAID_STATES = ['paid', 'in_delivery', 'delivered', 'completed'];

export default function MyOrders() {
  const { t } = useI18n();
  const { money } = useSettings();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [group, setGroup] = useState('all');
  const [revealId, setRevealId] = useState<string | null>(null);

  /** an order whose credentials have been unlocked for this buyer */
  const canReveal = (o: Order) =>
    PAID_STATES.includes(o.status) &&
    (o.order_items ?? []).some(
      (i) => i.product?.delivery_type === 'account' && i.product?.has_credentials,
    );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await api.orders.mine();
        if (!cancelled) setOrders(list);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const allowed = GROUPS[group] ?? [];
    return allowed.length ? orders.filter((o) => allowed.includes(o.status)) : orders;
  }, [orders, group]);

  if (loading) {
    return (
      <div className="container-app py-10">
        <LoadingBlock />
      </div>
    );
  }

  return (
    <div className="container-app py-8">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">{t('orders.title')}</h1>
          <p className="mt-1 text-sm text-ink-400">{orders.length} total order(s)</p>
        </div>
        <Link to="/browse" className="btn-secondary text-sm">
          {t('home.browseAll')}
        </Link>
      </div>

      <Tabs
        tabs={[
          { id: 'all', label: t('common.all') },
          { id: 'active', label: 'Active' },
          { id: 'completed', label: t('status.completed') },
          { id: 'closed', label: 'Closed' },
        ]}
        active={group}
        onChange={setGroup}
        className="mb-5"
      />

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Package className="h-6 w-6" />}
          title={t('orders.empty')}
          subtitle={t('cart.emptySub')}
          action={
            <Link to="/browse" className="btn-primary mt-1">
              {t('home.browseAll')} <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />
      ) : (
        <ul className="space-y-3">
          {filtered.map((order) => (
            <li key={order.id} className="card card-hover p-4 transition">
              <Link to={`/orders/${order.id}`} className="block">
                <div className="flex flex-wrap items-center gap-3">
                  {/* thumbnails */}
                  <div className="flex -space-x-2">
                    {(order.order_items ?? []).slice(0, 3).map((item) => (
                      <span
                        key={item.id}
                        className="h-12 w-12 overflow-hidden rounded-lg border-2 border-ink-800 bg-ink-900"
                      >
                        {item.image_snapshot ? (
                          <img src={item.image_snapshot} alt="" className="h-full w-full object-cover" />
                        ) : null}
                      </span>
                    ))}
                    {(order.order_items?.length ?? 0) > 3 && (
                      <span className="flex h-12 w-12 items-center justify-center rounded-lg border-2 border-ink-800 bg-ink-800 text-xs font-bold text-ink-300">
                        +{order.order_items!.length - 3}
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 text-sm font-semibold text-white">
                      <span className="font-mono">{order.reference}</span>
                      <StatusPill status={order.status} />
                    </p>
                    <p className="mt-1 truncate text-xs text-ink-400">
                      {(order.order_items ?? []).map((i) => i.title_snapshot).join(' · ') ||
                        '—'}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-500">
                      {new Date(order.created_at).toLocaleString()}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="font-display text-lg font-bold text-gold-400">
                      {money(order.total_usd)}
                    </p>
                    <p className="text-xs text-ink-500">{order.currency}</p>
                  </div>
                </div>
              </Link>

              {/* secure re-access to delivered account credentials */}
              {canReveal(order) && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-ink-700/70 pt-3">
                  <span className="text-xs text-ink-500">{t('product.credentialsHidden')}</span>
                  <button
                    type="button"
                    className="btn-secondary px-3 py-2 text-xs"
                    onClick={() => setRevealId(order.id)}
                  >
                    <KeyRound className="h-3.5 w-3.5" /> {t('orders.viewAccount')}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <DeliveryModal
        open={Boolean(revealId)}
        onClose={() => setRevealId(null)}
        orderId={revealId ?? ''}
      />
    </div>
  );
}
