import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShoppingCart, Zap, ShieldCheck, MapPin } from 'lucide-react';
import type { Product } from '../../types';
import { useSettings } from '../../context/SettingsContext';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../lib/i18n';
import { Avatar, Rating } from '../ui/Widgets';
import { Badge } from '../ui/Badge';

interface Props {
  product: Product;
  eager?: boolean;
}

export function ProductCard({ product, eager = false }: Props) {
  const { money } = useSettings();
  const { add } = useCart();
  const { user } = useAuth();
  const toast = useToast();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);

  const cover = product.images?.[0];
  const sellerName = product.seller?.display_name || product.seller?.username || 'Seller';

  const handleAdd = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      toast.info(t('nav.login') + ' required to add items');
      navigate('/login', { state: { from: `/product/${product.slug}` } });
      return;
    }
    setAdding(true);
    try {
      await add(product, 1);
      toast.success(`${product.title} — ${t('common.addToCart')} ✓`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setAdding(false);
    }
  };

  return (
    <Link
      to={`/product/${product.slug}`}
      className="card card-hover group flex h-full flex-col overflow-hidden"
      aria-label={product.title}
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-ink-900">
        {cover ? (
          <img
            src={cover}
            alt={product.title}
            loading={eager ? 'eager' : 'lazy'}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-ink-500">No image</div>
        )}

        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2.5">
          <div className="flex flex-wrap gap-1.5">
            {product.featured && <Badge tone="gold">★ Featured</Badge>}
            {product.instant_delivery && (
              <Badge tone="volt">
                <Zap className="h-3 w-3" /> {t('product.instant')}
              </Badge>
            )}
          </div>
          {product.compare_at_usd && product.compare_at_usd > product.price_usd && (
            <Badge tone="danger">
              −
              {Math.round(((product.compare_at_usd - product.price_usd) / product.compare_at_usd) * 100)}%
            </Badge>
          )}
        </div>

        {product.quantity <= 0 && (
          <div className="absolute inset-0 flex items-center justify-center bg-ink-950/70">
            <span className="rounded-lg border border-ink-600 bg-ink-900 px-3 py-1.5 text-sm font-bold text-ink-200">
              {t('product.soldOut')}
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2.5 p-3.5">
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-white transition group-hover:text-gold-300">
          {product.title}
        </h3>

        {product.rating_count > 0 && (
          <Rating value={product.rating_avg} count={product.rating_count} />
        )}

        <div className="flex items-center gap-2 text-xs text-ink-400">
          <Avatar name={sellerName} url={product.seller?.avatar_url} size="sm" verified={product.seller?.is_verified} />
          <span className="truncate font-medium text-ink-300">{sellerName}</span>
        </div>

        <div className="mt-auto flex items-end justify-between gap-2 pt-1">
          <div>
            <p className="font-display text-lg font-bold text-gold-400">{money(product.price_usd)}</p>
            <p className="flex items-center gap-1 text-[11px] text-ink-500">
              {product.region && (
                <>
                  <MapPin className="h-3 w-3" /> {product.region}
                </>
              )}
              {product.warranty_days > 0 && (
                <>
                  <ShieldCheck className="ml-1 h-3 w-3" /> {product.warranty_days}d
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={handleAdd}
            disabled={adding || product.quantity <= 0}
            aria-label={t('common.addToCart')}
            className="rounded-xl border border-ink-600 bg-ink-800 p-2.5 text-ink-200 transition hover:border-gold-500/60 hover:bg-gold-500 hover:text-ink-950 disabled:opacity-40"
          >
            <ShoppingCart className="h-4 w-4" />
          </button>
        </div>
      </div>
    </Link>
  );
}

export function ProductGrid({ products, eagerFirst = true }: { products: Product[]; eagerFirst?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-4">
      {products.map((product, index) => (
        <ProductCard key={product.id} product={product} eager={eagerFirst && index < 4} />
      ))}
    </div>
  );
}

export default ProductCard;
