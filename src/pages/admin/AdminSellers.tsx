import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, XCircle, Ban, Store, MessageCircle } from 'lucide-react';
import { api } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../lib/i18n';
import { countryName, countryFlag } from '../../lib/countries';
import { Avatar, Rating, SectionHeading } from '../../components/ui/Widgets';
import { Badge, StatusPill } from '../../components/ui/Badge';
import { EmptyState, LoadingBlock } from '../../components/ui/Feedback';
import type { Profile } from '../../types';

const TABS = ['pending', 'approved', 'rejected', 'suspended', 'all'] as const;

export default function AdminSellers() {
  const { t } = useI18n();
  const toast = useToast();
  const [users, setUsers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<(typeof TABS)[number]>('pending');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const list = await api.profile.listAll();
      setUsers(list.filter((u) => u.role === 'seller' || u.seller_status !== 'none'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const setStatus = async (userId: string, status: Profile['seller_status']) => {
    setBusyId(userId);
    try {
      await api.admin.setSellerStatus(userId, status);
      setUsers((current) =>
        current.map((u) => (u.id === userId ? { ...u, seller_status: status } : u)),
      );
      toast.success(`Seller marked as ${status}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusyId(null);
    }
  };

  const visible = useMemo(
    () => (tab === 'all' ? users : users.filter((u) => u.seller_status === tab)),
    [users, tab],
  );

  const pendingCount = users.filter((u) => u.seller_status === 'pending').length;

  if (loading) return <LoadingBlock />;

  return (
    <div>
      <SectionHeading
        title={t('admin.sellers')}
        subtitle={`${users.length} seller account(s) · ${pendingCount} pending review`}
      />

      <div className="mb-4 flex flex-wrap gap-1.5">
        {TABS.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => setTab(option)}
            className={`chip ${tab === option ? 'chip-active' : ''}`}
          >
            {option === 'all'
              ? t('common.all')
              : option === 'pending'
                ? t('status.pending')
                : option === 'approved'
                  ? t('status.approved')
                  : option === 'rejected'
                    ? t('status.rejected')
                    : option}
            {option === 'pending' && pendingCount > 0 ? ` (${pendingCount})` : ''}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={<Store className="h-6 w-6" />}
          title={t('common.noResults')}
          subtitle="No sellers in this state."
        />
      ) : (
        <ul className="space-y-3">
          {visible.map((seller) => (
            <li key={seller.id} className="card p-4">
              <div className="flex flex-wrap items-start gap-4">
                <Avatar
                  name={seller.display_name || seller.username}
                  url={seller.avatar_url}
                  size="lg"
                  verified={seller.is_verified}
                />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-white">
                      {seller.display_name || seller.username}
                    </span>
                    <StatusPill status={seller.seller_status} />
                    {seller.is_verified && <Badge tone="volt">{t('product.verified')}</Badge>}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-400">
                    @{seller.username} · {countryFlag(seller.country)}{' '}
                    {countryName(seller.country) || '—'} · joined{' '}
                    {new Date(seller.created_at).toLocaleDateString()}
                  </p>
                  {seller.bio && (
                    <p className="mt-2 line-clamp-2 max-w-2xl text-sm text-ink-300">{seller.bio}</p>
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-ink-400">
                    <Rating value={seller.rating_avg} count={seller.rating_count} />
                    <span>{seller.total_sales} sales</span>
                    <span>Payout: {seller.payout_method?.replace(/_/g, ' ') ?? '—'}</span>
                    {seller.seller_applied_at && (
                      <span>
                        Applied {new Date(seller.seller_applied_at).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {seller.seller_status !== 'approved' && (
                    <button
                      type="button"
                      className="btn-primary text-sm"
                      disabled={busyId === seller.id}
                      onClick={() => void setStatus(seller.id, 'approved')}
                    >
                      <CheckCircle2 className="h-4 w-4" /> Approve
                    </button>
                  )}
                  {seller.seller_status !== 'rejected' && (
                    <button
                      type="button"
                      className="btn-secondary text-sm"
                      disabled={busyId === seller.id}
                      onClick={() => void setStatus(seller.id, 'rejected')}
                    >
                      <XCircle className="h-4 w-4" /> Reject
                    </button>
                  )}
                  {seller.seller_status !== 'suspended' && (
                    <button
                      type="button"
                      className="btn-danger text-sm"
                      disabled={busyId === seller.id}
                      onClick={() => {
                        if (window.confirm(`Suspend ${seller.username}?`)) {
                          void setStatus(seller.id, 'suspended');
                        }
                      }}
                    >
                      <Ban className="h-4 w-4" /> Suspend
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-3 flex items-center gap-3 border-t border-ink-700/70 pt-3 text-xs text-ink-500">
                <MessageCircle className="h-3.5 w-3.5" />
                Contact via the platform messaging system — never share credentials in the dashboard.
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
