import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, Eye, Gauge, Boxes, Coins, X } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../lib/i18n';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Field, Input, Textarea } from '../../components/ui/Field';
import { EmptyState, LoadingBlock, Spinner } from '../../components/ui/Feedback';
import { RatingTable } from '../../components/efootball/RatingTable';
import { DivisionTable } from '../../components/efootball/DivisionTable';
import { divisionLabel, tierFor } from '../../components/efootball/constants';
import type { EfootballStock } from '../../types';

const EMPTY_FORM = {
  name: '',
  details: '',
  price: '',
  quantity: '1',
  rating: null as number | null,
  division_pvp: null as number | null,
  division_ai: null as number | null,
};

/**
 * eFootball-exclusive seller inventory.
 *
 * Every row is one eFootball account: custom stock name, rating (2250–3400),
 * PvP division, AI division, details, price and units. Nothing from any other
 * game is shown or stored on this screen.
 */
export default function EFootballInventory() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { money } = useSettings();
  const toast = useToast();

  const [stocks, setStocks] = useState<EfootballStock[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<EfootballStock | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const [preview, setPreview] = useState<EfootballStock | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EfootballStock | null>(null);

  const reload = async () => {
    if (!user) return;
    try {
      setStocks(await api.efootball.list(user.id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const stats = useMemo(() => {
    const units = stocks.reduce((sum, s) => sum + s.quantity, 0);
    const value = stocks.reduce((sum, s) => sum + s.price_usd * s.quantity, 0);
    const rated = stocks.filter((s) => Number.isFinite(s.rating));
    const avg = rated.length
      ? Math.round(rated.reduce((sum, s) => sum + s.rating, 0) / rated.length)
      : null;
    return { accounts: stocks.length, units, value, avg };
  }, [stocks]);

  const openNew = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  };

  const openEdit = (stock: EfootballStock) => {
    setEditing(stock);
    setForm({
      name: stock.name,
      details: stock.details ?? '',
      price: String(stock.price_usd),
      quantity: String(stock.quantity),
      rating: stock.rating,
      division_pvp: stock.division_pvp,
      division_ai: stock.division_ai,
    });
    setShowForm(true);
  };

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((cur) => ({ ...cur, [key]: value }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!form.name.trim()) return toast.error(t('efb.nameRequired'));
    if (form.rating == null) return toast.error(t('efb.ratingRequired'));

    setBusy(true);
    try {
      const payload = {
        name: form.name.trim(),
        rating: form.rating,
        division_pvp: form.division_pvp,
        division_ai: form.division_ai,
        details: form.details.trim() || null,
        price_usd: Math.max(0, Number(form.price) || 0),
        quantity: Math.max(0, Number(form.quantity) || 0),
      };
      if (editing) await api.efootball.update(editing.id, payload);
      else await api.efootball.create(payload);
      toast.success(t('efb.saved'));
      setShowForm(false);
      setEditing(null);
      setForm(EMPTY_FORM);
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await api.efootball.remove(deleteTarget.id);
      toast.success(t('efb.removed'));
      setDeleteTarget(null);
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingBlock />;

  return (
    <div className="space-y-5">
      {/* ------------------------------------------------------- header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-white sm:text-2xl">
            <Gauge className="h-5 w-5 text-gold-400" /> {t('efb.title')}
          </h1>
          <p className="mt-1 text-sm text-ink-400">{t('efb.subtitle')}</p>
        </div>
        <button type="button" className="btn-primary" onClick={openNew}>
          <Plus className="h-4 w-4" /> {t('efb.newStock')}
        </button>
      </div>

      {/* -------------------------------------------------------- stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { icon: Boxes, label: t('efb.statAccounts'), value: String(stats.accounts), tone: 'text-gold-400' },
          { icon: Plus, label: t('efb.statUnits'), value: String(stats.units), tone: 'text-volt-400' },
          { icon: Gauge, label: t('efb.statAvg'), value: stats.avg == null ? '—' : String(stats.avg), tone: 'text-ok-400' },
          { icon: Coins, label: t('efb.statValue'), value: money(stats.value), tone: 'text-gold-300' },
        ].map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="card p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-400">
                <Icon className={`h-3.5 w-3.5 ${s.tone}`} /> {s.label}
              </p>
              <p className={`mt-1.5 font-display text-xl font-bold ${s.tone}`}>{s.value}</p>
            </div>
          );
        })}
      </div>

      {/* --------------------------------------------------------- list */}
      {stocks.length === 0 ? (
        <EmptyState
          icon={<Gauge className="h-6 w-6" />}
          title={t('efb.empty')}
          subtitle={t('efb.emptySub')}
          action={
            <button type="button" className="btn-primary mt-1" onClick={openNew}>
              <Plus className="h-4 w-4" /> {t('efb.addFirst')}
            </button>
          }
        />
      ) : (
        <>
          {/* desktop table */}
          <div className="card hidden overflow-hidden md:block">
            <table className="th w-full">
              <thead>
                <tr>
                  <th className="th">{t('efb.colAccount')}</th>
                  <th className="th">{t('efb.colRating')}</th>
                  <th className="th">{t('efb.colDiv')}</th>
                  <th className="th">{t('efb.colPrice')}</th>
                  <th className="th">{t('efb.colStock')}</th>
                  <th className="th text-right">{t('efb.colActions')}</th>
                </tr>
              </thead>
              <tbody>
                {stocks.map((s) => (
                  <tr key={s.id} className="tr">
                    <td className="td">
                      <p className="font-semibold text-white">{s.name}</p>
                      {s.details && (
                        <p className="mt-0.5 line-clamp-1 max-w-xs text-xs text-ink-500">
                          {s.details}
                        </p>
                      )}
                    </td>
                    <td className="td">
                      <Badge tone={tierFor(s.rating).chip as 'neutral'}>★ {s.rating}</Badge>
                    </td>
                    <td className="td">
                      <div className="flex flex-wrap gap-1.5">
                        <span className="rounded-md border border-volt-500/40 bg-volt-500/10 px-2 py-0.5 text-[11px] font-semibold text-volt-300">
                          {t('efb.pvpShort')} · {s.division_pvp == null ? t('efb.notPlaced') : divisionLabel(s.division_pvp)}
                        </span>
                        <span className="rounded-md border border-gold-500/40 bg-gold-500/10 px-2 py-0.5 text-[11px] font-semibold text-gold-300">
                          {t('efb.aiShort')} · {s.division_ai == null ? t('efb.notPlaced') : divisionLabel(s.division_ai)}
                        </span>
                      </div>
                    </td>
                    <td className="td font-semibold text-gold-400">{money(s.price_usd)}</td>
                    <td className="td">
                      <span
                        className={`text-sm font-semibold ${s.quantity > 0 ? 'text-ok-400' : 'text-danger-400'}`}
                      >
                        {s.quantity}
                      </span>
                    </td>
                    <td className="td">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          className="btn-ghost px-2.5 py-1.5 text-xs"
                          onClick={() => setPreview(s)}
                          title={t('efb.previewTitle')}
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          className="btn-ghost px-2.5 py-1.5 text-xs"
                          onClick={() => openEdit(s)}
                          title={t('common.edit')}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          className="btn-danger px-2.5 py-1.5 text-xs"
                          onClick={() => setDeleteTarget(s)}
                          title={t('common.delete')}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* mobile cards */}
          <ul className="space-y-3 md:hidden">
            {stocks.map((s) => (
              <li key={s.id} className="card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">{s.name}</p>
                    <p className="mt-1 text-xs text-ink-500">{money(s.price_usd)}</p>
                  </div>
                  <Badge tone={tierFor(s.rating).chip as 'neutral'}>★ {s.rating}</Badge>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  <span className="rounded-md border border-volt-500/40 bg-volt-500/10 px-2 py-0.5 text-[11px] font-semibold text-volt-300">
                    {t('efb.pvpShort')} · {s.division_pvp == null ? t('efb.notPlaced') : divisionLabel(s.division_pvp)}
                  </span>
                  <span className="rounded-md border border-gold-500/40 bg-gold-500/10 px-2 py-0.5 text-[11px] font-semibold text-gold-300">
                    {t('efb.aiShort')} · {s.division_ai == null ? t('efb.notPlaced') : divisionLabel(s.division_ai)}
                  </span>
                  <span className="rounded-md border border-ink-600 bg-ink-800 px-2 py-0.5 text-[11px] font-semibold text-ink-300">
                    {t('efb.colStock')}: {s.quantity}
                  </span>
                </div>

                <div className="mt-3 flex gap-2">
                  <button type="button" className="btn-secondary flex-1 px-3 py-2 text-xs" onClick={() => setPreview(s)}>
                    <Eye className="h-3.5 w-3.5" /> {t('efb.previewTitle')}
                  </button>
                  <button type="button" className="btn-secondary flex-1 px-3 py-2 text-xs" onClick={() => openEdit(s)}>
                    <Pencil className="h-3.5 w-3.5" /> {t('common.edit')}
                  </button>
                  <button type="button" className="btn-danger px-3 py-2 text-xs" onClick={() => setDeleteTarget(s)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {/* --------------------------------------------------- add / edit */}
      <Modal
        open={showForm}
        onClose={() => setShowForm(false)}
        size="lg"
        title={editing ? t('efb.editStock') : t('efb.newStock')}
        footer={
          <div className="flex w-full gap-2">
            <button type="submit" form="efb-stock-form" className="btn-primary flex-1" disabled={busy}>
              {busy ? <Spinner className="h-4 w-4" /> : null}
              {t('common.save')}
            </button>
            <button type="button" className="btn-ghost flex-1" onClick={() => setShowForm(false)}>
              {t('common.cancel')}
            </button>
          </div>
        }
      >
        <form id="efb-stock-form" onSubmit={save} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('efb.stockName')} required>
              <Input
                value={form.name}
                onChange={(e) => set('name', e.target.value)}
                placeholder={t('efb.stockNamePh')}
                maxLength={80}
              />
            </Field>
            <Field label={t('efb.price')} required>
              <Input
                inputMode="decimal"
                value={form.price}
                onChange={(e) => set('price', e.target.value)}
                placeholder="49.99"
              />
            </Field>
          </div>

          <Field label={t('efb.details')}>
            <Textarea
              rows={3}
              value={form.details}
              onChange={(e) => set('details', e.target.value)}
              placeholder={t('efb.detailsPh')}
            />
          </Field>

          <Field label={t('efb.quantity')}>
            <Input
              inputMode="numeric"
              value={form.quantity}
              onChange={(e) => set('quantity', e.target.value)}
            />
          </Field>

          <RatingTable compact value={form.rating} onChange={(r) => set('rating', r)} />

          <DivisionTable
            pvp={form.division_pvp}
            ai={form.division_ai}
            onChange={(mode, v) => set(mode === 'pvp' ? 'division_pvp' : 'division_ai', v)}
          />
        </form>
      </Modal>

      {/* ------------------------------------------------------- preview */}
      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title={t('efb.previewTitle')}
        size="md"
      >
        {preview && (
          <div className="space-y-4">
            <div className="rounded-xl border border-ink-700 bg-ink-900/70 p-4">
              <p className="font-display text-lg font-bold text-white">{preview.name}</p>
              <p className="mt-1 text-sm text-gold-400">{money(preview.price_usd)}</p>
            </div>

            <dl className="grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-lg border border-ink-700 bg-ink-900/60 px-3 py-2">
                <dt className="text-xs uppercase tracking-wider text-ink-500">{t('efb.colRating')}</dt>
                <dd className="mt-0.5 font-semibold text-gold-300">{preview.rating}</dd>
              </div>
              <div className="rounded-lg border border-ink-700 bg-ink-900/60 px-3 py-2">
                <dt className="text-xs uppercase tracking-wider text-ink-500">{t('efb.colStock')}</dt>
                <dd className="mt-0.5 font-semibold text-ok-400">{preview.quantity}</dd>
              </div>
              <div className="rounded-lg border border-volt-500/30 bg-volt-500/10 px-3 py-2">
                <dt className="text-xs uppercase tracking-wider text-volt-400">{t('efb.pvpShort')}</dt>
                <dd className="mt-0.5 font-semibold text-volt-200">
                  {preview.division_pvp == null ? t('efb.notPlaced') : divisionLabel(preview.division_pvp)}
                </dd>
              </div>
              <div className="rounded-lg border border-gold-500/30 bg-gold-500/10 px-3 py-2">
                <dt className="text-xs uppercase tracking-wider text-gold-400">{t('efb.aiShort')}</dt>
                <dd className="mt-0.5 font-semibold text-gold-200">
                  {preview.division_ai == null ? t('efb.notPlaced') : divisionLabel(preview.division_ai)}
                </dd>
              </div>
            </dl>

            {preview.details && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-ink-500">
                  {t('efb.details')}
                </p>
                <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-ink-300">
                  {preview.details}
                </p>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* ------------------------------------------------------- delete */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={t('efb.deleteConfirm')}
        size="sm"
        footer={
          <div className="flex w-full gap-2">
            <button type="button" className="btn-danger flex-1" onClick={() => void remove()} disabled={busy}>
              {busy ? <Spinner className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />}
              {t('common.delete')}
            </button>
            <button type="button" className="btn-ghost flex-1" onClick={() => setDeleteTarget(null)}>
              <X className="h-4 w-4" /> {t('common.cancel')}
            </button>
          </div>
        }
      >
        <p className="text-sm text-ink-300">{t('efb.deleteText')}</p>
        {deleteTarget && (
          <p className="mt-3 rounded-lg border border-ink-700 bg-ink-900/70 px-3 py-2 text-sm font-semibold text-white">
            {deleteTarget.name}
          </p>
        )}
      </Modal>
    </div>
  );
}
