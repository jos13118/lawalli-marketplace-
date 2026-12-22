import React, { useCallback, useEffect, useState } from 'react';
import { Banknote, CheckCircle2, XCircle, Truck } from 'lucide-react';
import { api } from '../../lib/api';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../lib/i18n';
import { countryFlag, countryName } from '../../lib/countries';
import { SectionHeading } from '../../components/ui/Widgets';
import { StatusPill, Badge } from '../../components/ui/Badge';
import { EmptyState, LoadingBlock } from '../../components/ui/Feedback';
import { Modal } from '../../components/ui/Modal';
import { Field, Textarea } from '../../components/ui/Field';
import type { Withdrawal } from '../../types';

export default function AdminWithdrawals() {
  const { t } = useI18n();
  const { money } = useSettings();
  const toast = useToast();

  const [rows, setRows] = useState<Withdrawal[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [noteFor, setNoteFor] = useState<{ withdrawal: Withdrawal; action: 'approve' | 'reject' | 'pay' } | null>(null);
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    try {
      const list = await api.admin.withdrawals();
      setRows(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const process = async () => {
    if (!noteFor) return;
    setBusyId(noteFor.withdrawal.id);
    try {
      await api.admin.processWithdrawal(noteFor.withdrawal.id, noteFor.action, note.trim());
      toast.success(`Withdrawal ${noteFor.action}d`);
      setNoteFor(null);
      setNote('');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <LoadingBlock />;

  const pending = rows.filter((w) => w.status === 'pending');
  const pendingSum = pending.reduce((sum, w) => sum + w.amount_usd, 0);

  return (
    <div>
      <SectionHeading
        title={t('admin.withdrawals')}
        subtitle={`${pending.length} pending · ${money(pendingSum)} to process`}
      />

      {rows.length === 0 ? (
        <EmptyState
          icon={<Banknote className="h-6 w-6" />}
          title="No withdrawal requests"
          subtitle="Seller payout requests appear here for review."
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table-app min-w-[880px]">
            <thead>
              <tr>
                <th>Seller</th>
                <th>{t('common.total')}</th>
                <th>From</th>
                <th>Method</th>
                <th>Destination</th>
                <th>{t('common.status')}</th>
                <th>{t('common.date')}</th>
                <th>{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((w) => (
                <tr key={w.id}>
                  <td>
                    <span className="text-sm font-semibold text-white">
                      {w.seller?.display_name ?? 'Seller'}
                    </span>
                    <span className="block text-xs text-ink-500">
                      {countryFlag(w.seller?.country)} {countryName(w.seller?.country) || ''}
                    </span>
                  </td>
                  <td className="font-semibold text-gold-400">{money(w.amount_usd)}</td>
                  <td className="text-ink-400">
                    {w.source === 'platform_commission' ? 'Commission' : 'Earnings'}
                  </td>
                  <td className="capitalize text-ink-300">{w.method.replace(/_/g, ' ')}</td>
                  <td className="max-w-[200px] truncate text-ink-300">
                    {Object.values(w.destination ?? {}).join(' · ') || '—'}
                  </td>
                  <td>
                    <StatusPill status={w.status} />
                    {w.admin_note && (
                      <span className="mt-1 block max-w-[200px] truncate text-xs text-ink-500">
                        {w.admin_note}
                      </span>
                    )}
                  </td>
                  <td className="text-ink-400">{new Date(w.created_at).toLocaleDateString()}</td>
                  <td>
                    {w.status === 'pending' ? (
                      <span className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          className="btn-primary !px-2.5 py-1.5 text-xs"
                          disabled={busyId === w.id}
                          onClick={() => setNoteFor({ withdrawal: w, action: 'approve' })}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                        </button>
                        <button
                          type="button"
                          className="btn-secondary !px-2.5 py-1.5 text-xs"
                          disabled={busyId === w.id}
                          onClick={() => setNoteFor({ withdrawal: w, action: 'pay' })}
                        >
                          <Truck className="h-3.5 w-3.5" /> Mark paid
                        </button>
                        <button
                          type="button"
                          className="btn-danger !px-2.5 py-1.5 text-xs"
                          disabled={busyId === w.id}
                          onClick={() => setNoteFor({ withdrawal: w, action: 'reject' })}
                        >
                          <XCircle className="h-3.5 w-3.5" /> Reject
                        </button>
                      </span>
                    ) : (
                      <Badge tone="neutral">
                        {w.processed_at ? new Date(w.processed_at).toLocaleDateString() : '—'}
                      </Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-4 text-xs text-ink-500">
        Approving a withdrawal holds the funds; “Mark paid” records the actual transfer. Rejections
        return the money to the seller’s available balance.
      </p>

      <Modal
        open={Boolean(noteFor)}
        onClose={() => setNoteFor(null)}
        title={`${noteFor?.action ?? ''} withdrawal`}
        description={
          noteFor ? `${money(noteFor.withdrawal.amount_usd)} · ${noteFor.withdrawal.method}` : ''
        }
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setNoteFor(null)}>
              {t('common.cancel')}
            </button>
            <button
              type="button"
              className={noteFor?.action === 'reject' ? 'btn-danger' : 'btn-primary'}
              disabled={busyId !== null}
              onClick={() => void process()}
            >
              {t('common.confirm')}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-ink-300">
            Destination:{' '}
            <span className="text-white">
              {noteFor
                ? Object.values(noteFor.withdrawal.destination ?? {}).join(' · ')
                : ''}
            </span>
          </p>
          <Field label="Admin note" hint="Visible to the seller">
            <Textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Paid via Orange Money ref XYZ…"
            />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
