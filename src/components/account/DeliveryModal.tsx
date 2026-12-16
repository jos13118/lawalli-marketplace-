import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  PartyPopper,
  Mail,
  KeyRound,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  LifeBuoy,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../lib/i18n';
import { Modal } from '../ui/Modal';
import { Spinner } from '../ui/Feedback';
import { Badge } from '../ui/Badge';
import type { DeliveredCredential } from '../../types';

interface Props {
  open: boolean;
  onClose: () => void;
  orderId: string;
}

/**
 * "Your Account Has Been Delivered!" — the buyer-facing popup that reveals
 * the stored login credentials once (and only once) the payment is verified.
 */
export function DeliveryModal({ open, onClose, orderId }: Props) {
  const { t } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();

  const [creds, setCreds] = useState<DeliveredCredential[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visible, setVisible] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    if (!orderId) return;
    setLoading(true);
    setError(null);
    try {
      const rows = await api.orders.revealCredentials(orderId);
      setCreds(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setLoading(false);
    }
  }, [orderId, t]);

  useEffect(() => {
    if (open) void load();
    else {
      setCreds([]);
      setError(null);
      setVisible({});
    }
  }, [open, load]);

  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(label);
    } catch {
      toast.error(t('common.error'));
    }
  };

  const reference = creds[0]?.order_reference ?? orderId;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={t('delivery.title')}
      description={t('delivery.subtitle')}
      footer={
        <div className="flex w-full flex-col gap-2 sm:flex-row">
          <button
            type="button"
            className="btn-primary flex-1"
            onClick={() => {
              onClose();
              navigate(`/orders/${orderId}`);
            }}
          >
            <ExternalLink className="h-4 w-4" /> {t('delivery.viewPurchase')}
          </button>
          <button
            type="button"
            className="btn-secondary flex-1"
            onClick={() => {
              onClose();
              navigate('/help');
            }}
          >
            <LifeBuoy className="h-4 w-4" /> {t('delivery.support')}
          </button>
        </div>
      }
    >
      {/* celebration header */}
      <div className="-mx-5 -mt-5 mb-4 flex items-center gap-3 bg-ok-500/10 px-5 py-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ok-500/20">
          <PartyPopper className="h-6 w-6 text-ok-400" />
        </span>
        <div className="min-w-0">
          <p className="font-display text-base font-bold text-white">{t('delivery.celebration')}</p>
          <p className="text-xs text-ink-300">{t('delivery.subtitle')}</p>
        </div>
        <Badge tone="ok" className="ml-auto shrink-0">
          <ShieldCheck className="h-3.5 w-3.5" /> {t('delivery.paid')}
        </Badge>
      </div>

      {loading && (
        <div className="flex items-center justify-center gap-2 py-8 text-ink-400">
          <Spinner className="h-5 w-5" />
          <span className="text-sm">{t('delivery.unlocking')}</span>
        </div>
      )}

      {!loading && error && (
        <div className="rounded-xl border border-warn-500/40 bg-warn-500/10 p-4 text-sm text-warn-300">
          <p className="font-semibold">{error}</p>
          <button type="button" className="btn-ghost mt-2 text-xs" onClick={() => void load()}>
            <RefreshCw className="h-3.5 w-3.5" /> {t('common.retry')}
          </button>
        </div>
      )}

      {!loading && !error && creds.length === 0 && (
        <p className="rounded-xl border border-ink-700 bg-ink-900/60 p-4 text-sm text-ink-400">
          {t('delivery.none')}
        </p>
      )}

      <div className="space-y-4">
        {creds.map((c) => {
          const shown = visible[c.product_id] ?? true;
          return (
            <div
              key={c.product_id}
              className="overflow-hidden rounded-xl border border-ink-700 bg-ink-900/70"
            >
              <div className="flex items-start justify-between gap-3 border-b border-ink-700/70 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">{c.title}</p>
                  <p className="mt-0.5 text-xs text-ink-400">
                    {t('delivery.game')}: <span className="text-gold-300">{c.game_name}</span>
                    {c.stock_name ? (
                      <>
                        {' · '}
                        {t('delivery.stock')}: <span className="text-ink-200">{c.stock_name}</span>
                      </>
                    ) : null}
                  </p>
                </div>
                <Badge tone="gold" className="shrink-0">
                  {c.efootball_rating ? `★ ${c.efootball_rating}` : t('delivery.delivered')}
                </Badge>
              </div>

              <dl className="divide-y divide-ink-700/60 text-sm">
                {/* email */}
                <div className="flex flex-wrap items-center gap-2 px-4 py-3">
                  <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-400">
                    <Mail className="h-3.5 w-3.5 text-volt-400" /> {t('delivery.email')}
                  </dt>
                  <dd className="min-w-0 flex-1 break-all font-mono text-ink-100">
                    {c.account_email}
                  </dd>
                  <button
                    type="button"
                    className="btn-ghost shrink-0 px-2.5 py-1.5 text-xs"
                    onClick={() => void copy(c.account_email, t('delivery.emailCopied'))}
                  >
                    <Copy className="h-3.5 w-3.5" /> {t('delivery.copyEmail')}
                  </button>
                </div>

                {/* password */}
                <div className="flex flex-wrap items-center gap-2 px-4 py-3">
                  <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-400">
                    <KeyRound className="h-3.5 w-3.5 text-gold-400" /> {t('delivery.password')}
                  </dt>
                  <dd className="min-w-0 flex-1 break-all font-mono text-ink-100">
                    {shown ? c.account_password : '•'.repeat(Math.min(c.account_password.length, 16))}
                  </dd>
                  <button
                    type="button"
                    className="btn-ghost shrink-0 px-2.5 py-1.5 text-xs"
                    aria-label={shown ? t('delivery.hide') : t('delivery.show')}
                    onClick={() =>
                      setVisible((v) => ({ ...v, [c.product_id]: !(v[c.product_id] ?? true) }))
                    }
                  >
                    {shown ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    className="btn-ghost shrink-0 px-2.5 py-1.5 text-xs"
                    onClick={() => void copy(c.account_password, t('delivery.passCopied'))}
                  >
                    <Copy className="h-3.5 w-3.5" /> {t('delivery.copyPassword')}
                  </button>
                </div>

                {/* order id */}
                <div className="flex flex-wrap items-center gap-2 px-4 py-3">
                  <dt className="text-xs font-semibold uppercase tracking-wider text-ink-400">
                    {t('delivery.orderId')}
                  </dt>
                  <dd className="flex-1 font-mono text-xs text-ink-200">{reference}</dd>
                </div>
              </dl>
            </div>
          );
        })}
      </div>

      {!loading && creds.length > 0 && (
        <p className="mt-4 flex items-start gap-2 rounded-xl border border-ink-700 bg-ink-800/60 p-3 text-xs leading-relaxed text-ink-400">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ok-400" />
          {t('delivery.securityNote')}
        </p>
      )}
    </Modal>
  );
}

export default DeliveryModal;
