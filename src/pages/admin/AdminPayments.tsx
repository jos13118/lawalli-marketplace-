import React, { useEffect, useMemo, useState } from 'react';
import { Search, CreditCard, ShieldCheck } from 'lucide-react';
import { api } from '../../lib/api';
import { useSettings } from '../../context/SettingsContext';
import { useI18n } from '../../lib/i18n';
import { StatusPill, Badge } from '../../components/ui/Badge';
import { EmptyState, LoadingBlock, Spinner } from '../../components/ui/Feedback';
import type { Payment } from '../../types';

const FILTERS = ['all', 'verified', 'pending', 'failed', 'refunded'] as const;

export default function AdminPayments() {
  const { t } = useI18n();
  const { money } = useSettings();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const [q, setQ] = useState('');
  const [rechecking, setRechecking] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.admin
      .payments()
      .then((list) => {
        if (!cancelled) setPayments(list);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return payments.filter((p) => {
      if (filter !== 'all' && p.status !== filter) return false;
      if (!needle) return true;
      return (
        (p.provider_reference ?? '').toLowerCase().includes(needle) ||
        (p.order?.reference ?? '').toLowerCase().includes(needle)
      );
    });
  }, [payments, filter, q]);

  const totals = useMemo(() => {
    const verified = payments.filter((p) => p.status === 'verified');
    return {
      count: verified.length,
      sum: verified.reduce((acc, p) => acc + p.amount_usd, 0),
    };
  }, [payments]);

  const reverify = async (payment: Payment) => {
    setRechecking(payment.id);
    try {
      await api.orders.verify(
        payment.order_id,
        payment.provider,
        payment.provider_reference ?? payment.order_id,
      );
      setPayments((current) =>
        current.map((p): Payment =>
          p.id === payment.id
            ? { ...p, status: 'verified', verified_at: new Date().toISOString() }
            : p,
        ),
      );
    } catch {
      /* the provider refused — status stays as-is */
    } finally {
      setRechecking(null);
    }
  };

  if (loading) return <LoadingBlock />;

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-xl font-bold text-white sm:text-2xl">{t('admin.payments')}</h1>
        <p className="mt-1 text-sm text-ink-400">
          {totals.count} verified · {money(totals.sum)} collected
        </p>
      </div>

      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search reference…"
            className="input pl-10"
            aria-label="Search payments"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setFilter(option)}
              className={`chip ${filter === option ? 'chip-active' : ''}`}
            >
              {option === 'all' ? t('common.all') : option}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={<CreditCard className="h-6 w-6" />}
          title={t('common.noResults')}
          subtitle="Payments appear here after the first checkout."
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table-app min-w-[820px]">
            <thead>
              <tr>
                <th>Provider</th>
                <th>Reference</th>
                <th>Order</th>
                <th>{t('common.total')}</th>
                <th>Local</th>
                <th>Method</th>
                <th>{t('common.status')}</th>
                <th>{t('common.date')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {visible.map((payment) => (
                <tr key={payment.id}>
                  <td>
                    <Badge tone="volt">{payment.provider}</Badge>
                  </td>
                  <td className="max-w-[180px] truncate font-mono text-xs text-ink-300">
                    {payment.provider_reference ?? '—'}
                  </td>
                  <td className="font-mono text-xs text-ink-300">
                    {payment.order?.reference ?? '—'}
                  </td>
                  <td className="font-semibold text-white">{money(payment.amount_usd)}</td>
                  <td className="text-ink-400">
                    {payment.amount_local != null
                      ? `${payment.amount_local.toFixed(2)} ${payment.currency}`
                      : '—'}
                  </td>
                  <td className="capitalize text-ink-300">{payment.method?.replace(/_/g, ' ') ?? '—'}</td>
                  <td>
                    <StatusPill status={payment.status} />
                  </td>
                  <td className="text-ink-400">
                    {new Date(payment.created_at).toLocaleString()}
                  </td>
                  <td>
                    {payment.status === 'pending' && (
                      <button
                        type="button"
                        className="btn-ghost text-xs"
                        disabled={rechecking === payment.id}
                        onClick={() => void reverify(payment)}
                      >
                        {rechecking === payment.id ? (
                          <Spinner className="h-3.5 w-3.5" />
                        ) : (
                          <ShieldCheck className="h-3.5 w-3.5" />
                        )}
                        Re-verify
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-4 text-xs text-ink-500">
        Payment rows are written only after the provider confirms the transaction server-to-server —
        the dashboard never marks an order as paid manually.
      </p>
    </div>
  );
}
