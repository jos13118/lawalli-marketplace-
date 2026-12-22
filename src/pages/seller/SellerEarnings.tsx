import React, { useCallback, useEffect, useState } from 'react';
import { Wallet, Clock, TrendingUp, Banknote, Plus } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../lib/i18n';
import { WITHDRAWAL_METHODS } from '../../lib/payments';
import { StatCard, SectionHeading } from '../../components/ui/Widgets';
import { StatusPill, Badge } from '../../components/ui/Badge';
import { EmptyState, LoadingBlock, Spinner } from '../../components/ui/Feedback';
import { Modal } from '../../components/ui/Modal';
import { Field, Input, Select } from '../../components/ui/Field';
import type { CommissionOverview, Wallet as WalletRow, Withdrawal } from '../../types';

const MIN_WITHDRAWAL = 5;

export default function SellerEarnings() {
  const { t } = useI18n();
  const { user, isAdmin } = useAuth();
  const { money, commissionRate } = useSettings();
  const toast = useToast();

  const [wallet, setWallet] = useState<WalletRow | null>(null);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [commission, setCommission] = useState<CommissionOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [source, setSource] = useState<'seller_earnings' | 'platform_commission'>('seller_earnings');
  const [form, setForm] = useState<{ amount: string; method: string; destination: string }>({
    amount: '',
    method: WITHDRAWAL_METHODS[0].id,
    destination: '',
  });

  const sellerAvailable = wallet?.available_usd ?? 0;
  // The platform's 5% commission never enters a wallet — it is collected on
  // confirmed orders. Administrators withdraw it from here instead.
  const commissionAvailable = commission?.available_usd ?? 0;
  const withdrawable = isAdmin ? Math.max(sellerAvailable, commissionAvailable) : sellerAvailable;
  const canWithdraw = withdrawable >= MIN_WITHDRAWAL;

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const [walletRow, history, overview] = await Promise.all([
        api.seller.wallet(user.id),
        api.seller.withdrawals(user.id),
        // Commission is only available once migration 0015 is applied; a
        // missing RPC must not take the whole page down with it.
        isAdmin
          ? api.seller.commission().catch(() => null)
          : Promise.resolve(null),
      ]);
      setWallet(walletRow);
      setWithdrawals(history);
      setCommission(overview);
    } finally {
      setLoading(false);
    }
  }, [user, isAdmin]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    void load();
  }, [load]);

  // Keep the "withdraw from" selector pointing at a pot that actually exists —
  // an admin with only commission must not sit on an empty seller_earnings pot.
  useEffect(() => {
    if (!isAdmin) return;
    const options: Array<'seller_earnings' | 'platform_commission'> = [];
    if (sellerAvailable >= MIN_WITHDRAWAL) options.push('seller_earnings');
    if (commissionAvailable >= MIN_WITHDRAWAL) options.push('platform_commission');
    if (options.length > 0 && !options.includes(source)) setSource(options[0]);
  }, [isAdmin, sellerAvailable, commissionAvailable, source]);

  const balanceFor = (s: 'seller_earnings' | 'platform_commission') =>
    s === 'platform_commission' ? commissionAvailable : sellerAvailable;

  const doSubmit = async () => {
    const amount = Number(form.amount);
    if (!amount || amount < MIN_WITHDRAWAL) {
      toast.error(`Minimum withdrawal is $${MIN_WITHDRAWAL}`);
      return;
    }
    const chosen: 'seller_earnings' | 'platform_commission' =
      isAdmin && source === 'platform_commission' ? 'platform_commission' : 'seller_earnings';
    if (amount > balanceFor(chosen)) {
      toast.error(
        chosen === 'platform_commission'
          ? 'Amount exceeds the available commission balance'
          : 'Amount exceeds your available balance',
      );
      return;
    }
    if (!form.destination.trim()) {
      toast.error('Enter your payout destination');
      return;
    }
    setBusy(true);
    try {
      await api.seller.requestWithdrawal(amount, form.method, {
        account: form.destination.trim(),
      }, chosen);
      toast.success('Withdrawal requested — the administrator will review it shortly');
      setOpen(false);
      setForm({ amount: '', method: WITHDRAWAL_METHODS[0].id, destination: '' });
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingBlock />;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white sm:text-2xl">{t('seller.earnings')}</h1>
          <p className="mt-1 text-sm text-ink-400">
            {t('admin.commission')} {commissionRate}% · released after verified delivery
          </p>
        </div>
        <button
          type="button"
          className="btn-primary text-sm"
          onClick={() => setOpen(true)}
          disabled={!canWithdraw}
        >
          <Plus className="h-4 w-4" /> {t('seller.requestWithdrawal')}
        </button>
      </div>

      {isAdmin && commission?.is_admin && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold-500/30 bg-gold-500/10 px-4 py-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-gold-400">Platform commission (5%)</p>
            <p className="mt-0.5 text-sm text-ink-300">
              {money(commission.earned_usd)} collected · {money(commission.requested_usd)} requested ·{' '}
              {money(commission.paid_usd)} paid out
            </p>
          </div>
          <p className="text-lg font-bold text-gold-400">{money(commission.available_usd)}</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label={t('seller.available')}
          value={money(wallet?.available_usd ?? 0)}
          tone="ok"
          icon={<Wallet className="h-4 w-4" />}
          hint="Ready to withdraw"
        />
        <StatCard
          label={t('seller.pending')}
          value={money(wallet?.pending_usd ?? 0)}
          tone="gold"
          icon={<Clock className="h-4 w-4" />}
          hint="Released on delivery"
        />
        <StatCard
          label="Withdrawn"
          value={money(wallet?.withdrawn_usd ?? 0)}
          icon={<Banknote className="h-4 w-4" />}
        />
        <StatCard
          label={t('seller.lifetime')}
          value={money(wallet?.lifetime_earned_usd ?? 0)}
          tone="volt"
          icon={<TrendingUp className="h-4 w-4" />}
        />
      </div>

      <div className="mt-5 rounded-xl border border-ink-700 bg-ink-900/60 p-4 text-sm text-ink-300">
        How it works: when a buyer pays <span className="text-white">$100</span>,{' '}
        <span className="text-gold-400">$10 ({commissionRate}%)</span> is the platform commission
        and <span className="text-ok-400">$90</span> becomes your earnings — pending until the
        delivery is confirmed, then available for withdrawal.
      </div>

      <section className="mt-7">
        <SectionHeading title="Withdrawal history" />
        {withdrawals.length === 0 ? (
          <EmptyState
            icon={<Banknote className="h-6 w-6" />}
            title="No withdrawals yet"
            subtitle={`Request a payout of $${MIN_WITHDRAWAL} or more once you have available earnings.`}
            action={
              <button
                type="button"
                className="btn-primary mt-1"
                onClick={() => setOpen(true)}
                disabled={!canWithdraw}
              >
                {t('seller.requestWithdrawal')}
              </button>
            }
          />
        ) : (
          <div className="card overflow-x-auto">
            <table className="table-app min-w-[760px]">
              <thead>
                <tr>
                  <th>{t('common.date')}</th>
                  <th>{t('common.total')}</th>
                  <th>From</th>
                  <th>Method</th>
                  <th>Destination</th>
                  <th>{t('common.status')}</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {withdrawals.map((w) => (
                  <tr key={w.id}>
                    <td>{new Date(w.created_at).toLocaleDateString()}</td>
                    <td className="font-semibold text-gold-400">{money(w.amount_usd)}</td>
                    <td className="text-ink-400">
                      {w.source === 'platform_commission' ? 'Commission' : 'Earnings'}
                    </td>
                    <td className="capitalize">{w.method.replace(/_/g, ' ')}</td>
                    <td className="max-w-[180px] truncate text-ink-400">
                      {Object.values(w.destination ?? {}).join(' · ') || '—'}
                    </td>
                    <td>
                      <StatusPill status={w.status} />
                    </td>
                    <td className="max-w-[200px] truncate text-ink-400">{w.admin_note ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t('seller.requestWithdrawal')}
        description={`Available: ${money(withdrawable)} · minimum $${MIN_WITHDRAWAL}`}
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={busy}
              onClick={() => void doSubmit()}
            >
              {busy ? <Spinner className="h-4 w-4" /> : <Banknote className="h-4 w-4" />}
              {t('common.submit')}
            </button>
          </>
        }
      >
        <form onSubmit={(e) => { e.preventDefault(); void doSubmit(); }} className="space-y-4">
          {isAdmin && (sellerAvailable >= MIN_WITHDRAWAL || commissionAvailable >= MIN_WITHDRAWAL) && (
            <Field label="Withdraw from" hint="Commission is the platform's 5% share of confirmed orders">
              <Select
                value={source}
                onChange={(e) =>
                  setSource(e.target.value as 'seller_earnings' | 'platform_commission')
                }
              >
                {sellerAvailable >= MIN_WITHDRAWAL && (
                  <option value="seller_earnings">
                    Seller earnings — {money(sellerAvailable)}
                  </option>
                )}
                {commissionAvailable >= MIN_WITHDRAWAL && (
                  <option value="platform_commission">
                    Platform commission — {money(commissionAvailable)}
                  </option>
                )}
              </Select>
            </Field>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={`Amount (USD)`} required>
              <Input
                inputMode="decimal"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                placeholder="25.00"
              />
            </Field>
            <Field label="Method" required>
              <Select
                value={form.method}
                onChange={(e) => setForm({ ...form, method: e.target.value })}
              >
                {WITHDRAWAL_METHODS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field
            label="Destination"
            required
            hint="Bank account number, mobile money number or PayPal email"
          >
            <Input
              value={form.destination}
              onChange={(e) => setForm({ ...form, destination: e.target.value })}
              placeholder="077123456 / name@bank / you@paypal.com"
            />
          </Field>
          <div className="flex items-center gap-2 rounded-lg border border-ink-700 bg-ink-900/70 px-3 py-2 text-xs text-ink-400">
            <Badge tone="warn">{t('status.pending')}</Badge>
            Administrators review withdrawals within 24–48 hours.
          </div>
          <button type="submit" className="hidden" />
        </form>
      </Modal>
    </div>
  );
}
