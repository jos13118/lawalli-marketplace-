import React, { useCallback, useEffect, useState } from 'react';
import { Scale, RotateCcw, CheckCircle2, Gavel, ArrowRight } from 'lucide-react';
import { api } from '../../lib/api';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../lib/i18n';
import { SectionHeading, Tabs } from '../../components/ui/Widgets';
import { StatusPill, Badge } from '../../components/ui/Badge';
import { EmptyState, LoadingBlock, Spinner } from '../../components/ui/Feedback';
import { Modal } from '../../components/ui/Modal';
import { Field, Textarea } from '../../components/ui/Field';
import type { Dispute, Refund } from '../../types';

type Outcome = 'refund' | 'release' | 'close';

export default function AdminDisputes() {
  const { t } = useI18n();
  const { money } = useSettings();
  const toast = useToast();

  const [tab, setTab] = useState('disputes');
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [resolving, setResolving] = useState<{ dispute: Dispute; outcome: Outcome } | null>(null);
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    try {
      const [disputeList, refundList] = await Promise.all([
        api.admin.disputes(),
        api.admin.refunds(),
      ]);
      setDisputes(disputeList);
      setRefunds(refundList);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const resolve = async () => {
    if (!resolving) return;
    setBusy(true);
    try {
      await api.admin.resolveDispute(resolving.dispute.id, resolving.outcome, note.trim());
      toast.success(
        resolving.outcome === 'refund'
          ? 'Dispute resolved — buyer refunded'
          : resolving.outcome === 'release'
            ? 'Dispute resolved — payment released to seller'
            : 'Dispute closed',
      );
      setResolving(null);
      setNote('');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  };

  const processRefund = async (refund: Refund, action: 'approve' | 'reject') => {
    setBusy(true);
    try {
      await api.admin.processRefund(refund.id, action);
      setRefunds((current) =>
        current.map((r): Refund =>
          r.id === refund.id
            ? { ...r, status: action === 'approve' ? 'approved' : 'rejected' }
            : r,
        ),
      );
      toast.success(`Refund ${action}d`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingBlock />;

  const openDisputes = disputes.filter((d) => ['open', 'under_review'].includes(d.status));
  const pendingRefunds = refunds.filter((r) => r.status === 'pending');

  return (
    <div>
      <SectionHeading
        title={t('admin.disputes')}
        subtitle={`${openDisputes.length} open dispute(s) · ${pendingRefunds.length} pending refund(s)`}
        action={
          <Tabs
            tabs={[
              { id: 'disputes', label: t('admin.disputes'), badge: openDisputes.length },
              { id: 'refunds', label: t('admin.refunds'), badge: pendingRefunds.length },
            ]}
            active={tab}
            onChange={setTab}
          />
        }
      />

      {tab === 'disputes' ? (
        disputes.length === 0 ? (
          <EmptyState
            icon={<Scale className="h-6 w-6" />}
            title="No disputes"
            subtitle="Disputes opened by buyers will appear here."
          />
        ) : (
          <ul className="space-y-3">
            {disputes.map((dispute) => (
              <li key={dispute.id} className="card p-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2.5 text-sm font-semibold text-white">
                      <span className="font-mono">{dispute.order?.reference ?? '—'}</span>
                      <StatusPill status={dispute.status} />
                      <Badge tone="neutral">{dispute.reason}</Badge>
                    </p>
                    <p className="mt-1.5 max-w-3xl text-sm text-ink-300">{dispute.description}</p>
                    <p className="mt-1.5 text-xs text-ink-500">
                      Opened {new Date(dispute.created_at).toLocaleString()} · order{' '}
                      {money(dispute.order?.total_usd ?? 0)}
                      {dispute.resolution_note && ` · ${dispute.resolution_note}`}
                    </p>
                  </div>

                  {['open', 'under_review'].includes(dispute.status) && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="btn-danger text-sm"
                        onClick={() => setResolving({ dispute, outcome: 'refund' })}
                      >
                        <RotateCcw className="h-4 w-4" /> Refund buyer
                      </button>
                      <button
                        type="button"
                        className="btn-primary text-sm"
                        onClick={() => setResolving({ dispute, outcome: 'release' })}
                      >
                        <CheckCircle2 className="h-4 w-4" /> Release to seller
                      </button>
                      <button
                        type="button"
                        className="btn-ghost text-sm"
                        onClick={() => setResolving({ dispute, outcome: 'close' })}
                      >
                        <Gavel className="h-4 w-4" /> Close
                      </button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )
      ) : refunds.length === 0 ? (
        <EmptyState
          icon={<RotateCcw className="h-6 w-6" />}
          title="No refunds"
          subtitle="Refund requests created by dispute resolution appear here."
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table-app min-w-[720px]">
            <thead>
              <tr>
                <th>Order</th>
                <th>{t('common.total')}</th>
                <th>Reason</th>
                <th>{t('common.status')}</th>
                <th>{t('common.date')}</th>
                <th>{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {refunds.map((refund) => (
                <tr key={refund.id}>
                  <td className="font-mono text-sm">{refund.order?.reference ?? '—'}</td>
                  <td className="font-semibold text-gold-400">{money(refund.amount_usd)}</td>
                  <td className="max-w-[240px] truncate text-ink-300">{refund.reason || '—'}</td>
                  <td>
                    <StatusPill status={refund.status} />
                  </td>
                  <td className="text-ink-400">
                    {new Date(refund.created_at).toLocaleDateString()}
                  </td>
                  <td>
                    {refund.status === 'pending' ? (
                      <span className="flex gap-1.5">
                        <button
                          type="button"
                          className="btn-primary !px-2.5 py-1.5 text-xs"
                          disabled={busy}
                          onClick={() => void processRefund(refund, 'approve')}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className="btn-danger !px-2.5 py-1.5 text-xs"
                          disabled={busy}
                          onClick={() => void processRefund(refund, 'reject')}
                        >
                          Reject
                        </button>
                      </span>
                    ) : (
                      <span className="text-xs text-ink-500">
                        {refund.processed_at ? new Date(refund.processed_at).toLocaleDateString() : '—'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={Boolean(resolving)}
        onClose={() => setResolving(null)}
        title={
          resolving?.outcome === 'refund'
            ? 'Refund the buyer'
            : resolving?.outcome === 'release'
              ? 'Release payment to seller'
              : 'Close the dispute'
        }
        description={resolving ? resolving.dispute.order?.reference : ''}
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setResolving(null)}>
              {t('common.cancel')}
            </button>
            <button
              type="button"
              className={resolving?.outcome === 'refund' ? 'btn-danger' : 'btn-primary'}
              disabled={busy}
              onClick={() => void resolve()}
            >
              {busy ? <Spinner className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
              {t('common.confirm')}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-ink-300">
            {resolving?.outcome === 'refund'
              ? 'The buyer is refunded through the original payment method and the order is closed. Seller earnings for the item are cancelled.'
              : resolving?.outcome === 'release'
                ? 'Escrow is released to the seller and the order completes. Use this when the seller delivered correctly.'
                : 'The dispute is closed without financial movement. Use only when both parties agree.'}
          </p>
          <Field label="Resolution note" hint="Stored on the dispute record">
            <Textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Evidence reviewed: screenshots in chat…"
            />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
