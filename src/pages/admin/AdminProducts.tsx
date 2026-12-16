import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Package, Trash2, Star, Eye, EyeOff } from 'lucide-react';
import { api } from '../../lib/api';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../lib/i18n';
import { StatusPill, Badge } from '../../components/ui/Badge';
import { SectionHeading } from '../../components/ui/Widgets';
import { EmptyState, LoadingBlock } from '../../components/ui/Feedback';
import { Modal } from '../../components/ui/Modal';
import type { Product, ProductStatus } from '../../types';

const STATUSES: Array<ProductStatus | 'all'> = ['all', 'active', 'draft', 'paused', 'sold_out'];

export default function AdminProducts() {
  const { t } = useI18n();
  const { money } = useSettings();
  const toast = useToast();

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<ProductStatus | 'all'>('all');
  const [confirmDelete, setConfirmDelete] = useState<Product | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api.products
      .list({ allStatuses: true, limit: 500 })
      .then((result) => {
        if (!cancelled) setProducts(result.items);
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
    return products.filter((p) => {
      if (status !== 'all' && p.status !== status) return false;
      if (!needle) return true;
      return p.title.toLowerCase().includes(needle);
    });
  }, [products, q, status]);

  const patch = async (product: Product, next: Partial<Product>, message: string) => {
    setBusy(true);
    try {
      await api.products.save({ id: product.id, ...next });
      setProducts((current) =>
        current.map((p) => (p.id === product.id ? { ...p, ...next } : p)),
      );
      toast.success(message);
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

  return (
    <div>
      <SectionHeading
        title={t('admin.products')}
        subtitle={`${products.length} listing(s) · ${products.filter((p) => p.status === 'active').length} live`}
      />

      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search listings…"
            className="input pl-10"
            aria-label="Search listings"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {STATUSES.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setStatus(option)}
              className={`chip ${status === option ? 'chip-active' : ''}`}
            >
              {option === 'all'
                ? t('common.all')
                : t(`status.${option}`) === `status.${option}`
                  ? option.replace(/_/g, ' ')
                  : t(`status.${option}`)}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={<Package className="h-6 w-6" />}
          title={t('common.noResults')}
          subtitle={t('common.tryAgain')}
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table-app min-w-[860px]">
            <thead>
              <tr>
                <th>Listing</th>
                <th>Seller</th>
                <th>Category</th>
                <th>{t('common.price')}</th>
                <th>Stock</th>
                <th>Views / Sales</th>
                <th>{t('common.status')}</th>
                <th>{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((product) => (
                <tr key={product.id}>
                  <td>
                    <span className="flex items-center gap-2.5">
                      <span className="h-10 w-12 shrink-0 overflow-hidden rounded bg-ink-900">
                        {product.images?.[0] && (
                          <img src={product.images[0]} alt="" className="h-full w-full object-cover" />
                        )}
                      </span>
                      <span className="min-w-0">
                        <Link
                          to={`/product/${product.slug}`}
                          className="block max-w-[220px] truncate text-sm font-semibold text-white hover:text-gold-300"
                        >
                          {product.title}
                        </Link>
                        <span className="block text-xs text-ink-500">
                          {new Date(product.created_at).toLocaleDateString()}
                        </span>
                      </span>
                    </span>
                  </td>
                  <td className="text-ink-300">
                    @{product.seller?.username ?? '—'}
                  </td>
                  <td>
                    {product.category ? (
                      <Badge tone="neutral">{product.category.name}</Badge>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="font-semibold text-gold-400">{money(product.price_usd)}</td>
                  <td className="text-ink-300">{product.quantity}</td>
                  <td className="text-ink-300">
                    {product.views} / {product.sales_count}
                  </td>
                  <td>
                    <StatusPill status={product.status} />
                  </td>
                  <td>
                    <span className="flex gap-1.5">
                      <button
                        type="button"
                        className="btn-ghost !px-2"
                        disabled={busy}
                        title="Toggle visibility"
                        aria-label="Toggle visibility"
                        onClick={() =>
                          void patch(
                            product,
                            { status: product.status === 'active' ? 'paused' : 'active' },
                            product.status === 'active' ? 'Listing paused' : 'Listing activated',
                          )
                        }
                      >
                        {product.status === 'active' ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        className="btn-ghost !px-2"
                        disabled={busy}
                        title="Feature / unfeature"
                        aria-label="Feature / unfeature"
                        onClick={() =>
                          void patch(
                            product,
                            { featured: !product.featured },
                            product.featured ? 'Removed from featured' : 'Marked as featured',
                          )
                        }
                      >
                        <Star
                          className={`h-4 w-4 ${product.featured ? 'fill-gold-400 text-gold-400' : ''}`}
                        />
                      </button>
                      <button
                        type="button"
                        className="btn-ghost !px-2 hover:!text-danger-400"
                        onClick={() => setConfirmDelete(product)}
                        title={t('common.delete')}
                        aria-label={t('common.delete')}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
          This permanently removes the listing. Order history keeps its snapshots.
        </p>
      </Modal>
    </div>
  );
}
