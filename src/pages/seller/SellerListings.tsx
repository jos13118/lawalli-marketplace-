import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Pencil, Trash2, Eye, EyeOff, Package } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../lib/i18n';
import { StatusPill, Badge } from '../../components/ui/Badge';
import { EmptyState, LoadingBlock } from '../../components/ui/Feedback';
import { Modal } from '../../components/ui/Modal';
import type { Product, ProductStatus } from '../../types';

const FILTERS = ['all', 'active', 'draft', 'paused', 'sold_out'] as const;

export default function SellerListings() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { money } = useSettings();
  const toast = useToast();

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const [confirmDelete, setConfirmDelete] = useState<Product | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    if (!user) return;
    try {
      const list = await api.products.sellerProducts(user.id, true);
      setProducts(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const visible = useMemo(
    () => (filter === 'all' ? products : products.filter((p) => p.status === filter)),
    [products, filter],
  );

  const toggleStatus = async (product: Product) => {
    const next: ProductStatus = product.status === 'active' ? 'paused' : 'active';
    setBusy(true);
    try {
      await api.products.save({ id: product.id, status: next });
      setProducts((current) =>
        current.map((p) => (p.id === product.id ? { ...p, status: next } : p)),
      );
      toast.success(next === 'active' ? 'Listing is live' : 'Listing paused');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirmDelete) return;
    setBusy(true);
    try {
      await api.products.remove(confirmDelete.id);
      setProducts((current) => current.filter((p) => p.id !== confirmDelete.id));
      toast.success('Listing deleted');
      setConfirmDelete(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingBlock />;

  const counts = {
    all: products.length,
    active: products.filter((p) => p.status === 'active').length,
    draft: products.filter((p) => p.status === 'draft').length,
    paused: products.filter((p) => p.status === 'paused').length,
    sold_out: products.filter((p) => p.status === 'sold_out').length,
  };

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white sm:text-2xl">{t('seller.listings')}</h1>
          <p className="mt-1 text-sm text-ink-400">
            {counts.active} live · {products.reduce((s, p) => s + p.sales_count, 0)} total sales
          </p>
        </div>
        <Link to="/seller/listings/new" className="btn-primary text-sm">
          <Plus className="h-4 w-4" /> {t('seller.newListing')}
        </Link>
      </div>

      <div className="mb-4 flex flex-wrap gap-1.5">
        {FILTERS.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => setFilter(option)}
            className={`chip ${filter === option ? 'chip-active' : ''}`}
          >
            {option === 'all'
              ? t('common.all')
              : t(`status.${option}`) === `status.${option}`
                ? option.replace(/_/g, ' ')
                : t(`status.${option}`)} ({counts[option]})
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={<Package className="h-6 w-6" />}
          title={t('seller.noListings')}
          subtitle={t('seller.noListingsSub')}
          action={
            <Link to="/seller/listings/new" className="btn-primary mt-1">
              <Plus className="h-4 w-4" /> {t('seller.newListing')}
            </Link>
          }
        />
      ) : (
        <ul className="space-y-3">
          {visible.map((product) => (
            <li key={product.id} className="card p-4">
              <div className="flex flex-wrap items-center gap-4">
                <Link
                  to={`/seller/listings/${product.id}/edit`}
                  className="h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-ink-900"
                >
                  {product.images?.[0] && (
                    <img src={product.images[0]} alt="" className="h-full w-full object-cover" />
                  )}
                </Link>

                <div className="min-w-0 flex-1">
                  <Link
                    to={`/seller/listings/${product.id}/edit`}
                    className="line-clamp-1 text-sm font-semibold text-white hover:text-gold-300"
                  >
                    {product.title}
                  </Link>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-ink-400">
                    <StatusPill status={product.status} />
                    {product.category && <Badge tone="neutral">{product.category.name}</Badge>}
                    <span>
                      {product.views} {t('product.views')} · {product.sales_count}{' '}
                      {t('product.sold')}
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <p className="font-display text-lg font-bold text-gold-400">
                    {money(product.price_usd)}
                  </p>
                  <p className="text-xs text-ink-500">
                    {product.quantity} {t('product.inStock')}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <Link
                    to={`/product/${product.slug}`}
                    className="btn-ghost !px-2.5"
                    title={t('common.view')}
                    aria-label={t('common.view')}
                  >
                    <Eye className="h-4 w-4" />
                  </Link>
                  <button
                    type="button"
                    className="btn-ghost !px-2.5"
                    disabled={busy}
                    onClick={() => void toggleStatus(product)}
                    title={product.status === 'active' ? 'Pause' : 'Activate'}
                    aria-label={product.status === 'active' ? 'Pause' : 'Activate'}
                  >
                    {product.status === 'active' ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                  <Link
                    to={`/seller/listings/${product.id}/edit`}
                    className="btn-ghost !px-2.5"
                    title={t('common.edit')}
                    aria-label={t('common.edit')}
                  >
                    <Pencil className="h-4 w-4" />
                  </Link>
                  <button
                    type="button"
                    className="btn-ghost !px-2.5 hover:!text-danger-400"
                    onClick={() => setConfirmDelete(product)}
                    title={t('common.delete')}
                    aria-label={t('common.delete')}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title={t('common.delete')}
        description={confirmDelete?.title}
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setConfirmDelete(null)}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn-danger" disabled={busy} onClick={() => void remove()}>
              {t('common.delete')}
            </button>
          </>
        }
      >
        <p className="text-sm text-ink-300">
          This permanently removes the listing and its images. Completed orders keep their records.
        </p>
      </Modal>
    </div>
  );
}
