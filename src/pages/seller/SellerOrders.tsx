import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Truck, Receipt, ExternalLink, MessageCircle, CheckCircle2, ImagePlus, X } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../lib/i18n';
import { uploadDeliveryEvidence, validateImage } from '../../lib/storage';
import { StatusPill, Badge } from '../../components/ui/Badge';
import { EmptyState, LoadingBlock, Spinner } from '../../components/ui/Feedback';
import { Modal } from '../../components/ui/Modal';
import { Field, Textarea } from '../../components/ui/Field';
import type { Order, OrderItem } from '../../types';

interface SellerRow {
  order: Order;
  items: OrderItem[];
}

export default function SellerOrders() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { money } = useSettings();
  const toast = useToast();

  const [rows, setRows] = useState<SellerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [delivering, setDelivering] = useState<Order | null>(null);
  const [evidence, setEvidence] = useState('');
  const [evidenceFiles, setEvidenceFiles] = useState<File[]>([]);
  const evidenceFileRef = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const list = await api.orders.sellerOrders(user.id);
      setRows(list as SellerRow[]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  const markDelivered = async () => {
    if (!delivering) return;
    setBusy(true);
    try {
      const now = new Date().toISOString();
      const entries: Array<{ label: string; at: string; path?: string }> = [
        { label: evidence.trim() || 'Credentials delivered in chat', at: now },
      ];
      // Screenshots go into the private delivery-evidence bucket first; delivery
      // is not confirmed if any upload fails.
      for (const file of evidenceFiles) {
        const path = await uploadDeliveryEvidence(delivering.id, file);
        entries.push({ label: `Screenshot: ${file.name}`, at: now, path });
      }
      await api.orders.markDelivered(delivering.id, entries);
      toast.success('Marked as delivered — the buyer has been notified');
      setDelivering(null);
      setEvidence('');
      setEvidenceFiles([]);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  };

  const closeDeliverModal = () => {
    if (busy) return;
    setDelivering(null);
    setEvidenceFiles([]);
  };

  const onPickEvidence = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!files.length) return;
    const rejected = files.find((f) => validateImage(f, 'evidence'));
    if (rejected) {
      toast.error(validateImage(rejected, 'evidence') ?? 'Invalid image');
      return;
    }
    setEvidenceFiles((cur) => [...cur, ...files].slice(0, 4));
  };

  const openChat = async (order: Order) => {
    if (!user) return;
    try {
      const conversationId = await api.messages.open(order.buyer_id);
      navigate(`/messages?c=${conversationId}`);
    } catch {
      toast.error(t('common.error'));
    }
  };

  if (loading) return <LoadingBlock />;

  if (rows.length === 0) {
    return (
      <div>
        <h1 className="mb-5 text-xl font-bold text-white sm:text-2xl">{t('seller.orders')}</h1>
        <EmptyState
          icon={<Receipt className="h-6 w-6" />}
          title="No orders yet"
          subtitle="When a buyer pays for your listing, it appears here with everything you need to deliver."
          action={
            <Link to="/seller/listings" className="btn-secondary mt-1">
              {t('seller.listings')}
            </Link>
          }
        />
      </div>
    );
  }

  const pending = rows.filter(({ order }) => ['paid', 'in_delivery'].includes(order.status));

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-xl font-bold text-white sm:text-2xl">{t('seller.orders')}</h1>
        <p className="mt-1 text-sm text-ink-400">
          {pending.length} awaiting delivery · {rows.length} total
        </p>
      </div>

      <ul className="space-y-3">
        {rows.map(({ order, items }) => {
          const canDeliver = ['paid', 'in_delivery'].includes(order.status);
          const earnings = items.reduce((sum, item) => sum + item.seller_earnings_usd, 0);
          return (
            <li key={`${order.id}-${items[0]?.id ?? ''}`} className="card p-4">
              <div className="flex flex-wrap items-start gap-4">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2.5 text-sm font-semibold text-white">
                    <span className="font-mono">{order.reference}</span>
                    <StatusPill status={order.status} />
                    {order.dispute_open && <Badge tone="danger">{t('status.disputed')}</Badge>}
                  </p>
                  <p className="mt-1.5 text-sm text-ink-300">
                    {items.map((item) => item.title_snapshot).join(' · ')}
                  </p>
                  <p className="mt-1 text-xs text-ink-400">
                    {t('product.seller')}: {order.buyer?.display_name ?? 'Buyer'} ·{' '}
                    {new Date(order.created_at).toLocaleString()}
                  </p>
                </div>

                <div className="text-right">
                  <p className="font-display text-lg font-bold text-gold-400">
                    {money(items.reduce((s, i) => s + i.price_usd * i.quantity, 0))}
                  </p>
                  <p className="text-xs text-ok-400">
                    {t('common.commission')}: {money(earnings)} net
                  </p>
                </div>

                <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                  {canDeliver && (
                    <button
                      type="button"
                      className="btn-primary text-sm"
                      onClick={() => setDelivering(order)}
                    >
                      <Truck className="h-4 w-4" /> Mark delivered
                    </button>
                  )}
                  <button type="button" className="btn-secondary text-sm" onClick={() => void openChat(order)}>
                    <MessageCircle className="h-4 w-4" /> {t('nav.messages')}
                  </button>
                  <Link to={`/orders/${order.id}`} className="btn-ghost text-sm" title={t('common.view')}>
                    <ExternalLink className="h-4 w-4" />
                  </Link>
                </div>
              </div>

              {items.some((item) => item.delivered_at) && (
                <p className="mt-3 flex items-center gap-1.5 border-t border-ink-700/70 pt-3 text-xs text-ok-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Delivered{' '}
                  {items.find((i) => i.delivered_at) &&
                    new Date(items.find((i) => i.delivered_at)!.delivered_at!).toLocaleString()}
                </p>
              )}
            </li>
          );
        })}
      </ul>

      <Modal
        open={Boolean(delivering)}
        onClose={closeDeliverModal}
        title="Mark order as delivered"
        description={delivering?.reference}
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={closeDeliverModal}>
              {t('common.cancel')}
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={busy}
              onClick={() => void markDelivered()}
            >
              {busy ? <Spinner className="h-4 w-4" /> : <Truck className="h-4 w-4" />}
              Confirm delivery
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-ink-300">
            Confirm only after you have shared the credentials in the protected order chat. The
            payment stays in escrow until the buyer confirms receipt.
          </p>
          <Field label="Delivery note" hint="Stored as delivery evidence">
            <Textarea
              rows={3}
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
              placeholder="Email + password sent in chat at 14:32…"
            />
          </Field>

          <Field
            label="Proof screenshots"
            hint="Optional · up to 4 images · visible only to the buyer and admins"
          >
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                {evidenceFiles.map((file, index) => (
                  <span
                    key={`${file.name}-${index}`}
                    className="flex items-center gap-1.5 rounded-lg border border-ink-700 bg-ink-900 px-2 py-1 text-xs text-ink-300"
                  >
                    <ImagePlus className="h-3.5 w-3.5 text-gold-400" />
                    <span className="max-w-[140px] truncate">{file.name}</span>
                    <button
                      type="button"
                      aria-label={t('common.delete')}
                      className="text-ink-500 hover:text-danger-400"
                      onClick={() =>
                        setEvidenceFiles((cur) => cur.filter((_, i) => i !== index))
                      }
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
              <button
                type="button"
                className="btn-secondary text-sm"
                onClick={() => evidenceFileRef.current?.click()}
                disabled={evidenceFiles.length >= 4}
              >
                <ImagePlus className="h-4 w-4" /> Add screenshots
              </button>
              <input
                ref={evidenceFileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                multiple
                className="hidden"
                onChange={onPickEvidence}
              />
            </div>
          </Field>
        </div>
      </Modal>
    </div>
  );
}
