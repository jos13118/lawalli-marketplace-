import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShoppingCart, Trash2, ArrowRight, ShieldCheck, Minus, Plus } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useSettings } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useI18n } from '../lib/i18n';
import { EmptyState, LoadingBlock } from '../components/ui/Feedback';

export default function Cart() {
  const { t } = useI18n();
  const { lines, subtotalUsd, loading, setQuantity, remove } = useCart();
  const { money, commissionRate } = useSettings();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const checkout = () => {
    if (!user) {
      toast.info(t('nav.login') + ' required to checkout');
      navigate('/login', { state: { from: '/cart' } });
      return;
    }
    navigate('/checkout');
  };

  if (loading) {
    return (
      <div className="container-app py-10">
        <LoadingBlock />
      </div>
    );
  }

  return (
    <div className="container-app py-8">
      <div className="mb-6 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-white">{t('cart.title')}</h1>
        {lines.length > 0 && (
          <span className="text-sm text-ink-400">
            {lines.reduce((sum, line) => sum + line.quantity, 0)} item(s)
          </span>
        )}
      </div>

      {lines.length === 0 ? (
        <EmptyState
          icon={<ShoppingCart className="h-6 w-6" />}
          title={t('cart.empty')}
          subtitle={t('cart.emptySub')}
          action={
            <Link to="/browse" className="btn-primary mt-1">
              {t('home.browseAll')} <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px] lg:items-start">
          <ul className="space-y-3">
            {lines.map((line) => {
              const product = line.product;
              if (!product) return null;
              return (
                <li key={line.product_id} className="card p-4">
                  <div className="flex gap-4">
                    <Link
                      to={`/product/${product.slug}`}
                      className="h-20 w-24 shrink-0 overflow-hidden rounded-lg bg-ink-900"
                    >
                      {product.images?.[0] ? (
                        <img
                          src={product.images[0]}
                          alt={product.title}
                          className="h-full w-full object-cover"
                        />
                      ) : null}
                    </Link>

                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/product/${product.slug}`}
                        className="line-clamp-2 text-sm font-semibold text-white hover:text-gold-300"
                      >
                        {product.title}
                      </Link>
                      <p className="mt-1 text-xs text-ink-400">
                        {product.seller?.display_name ?? product.seller?.username ?? 'Seller'}
                      </p>
                      <p className="mt-1.5 font-display text-base font-bold text-gold-400">
                        {money(product.price_usd)}
                      </p>
                    </div>

                    <div className="flex flex-col items-end justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void remove(line.product_id);
                          toast.success(t('cart.remove'));
                        }}
                        className="rounded-lg p-2 text-ink-400 transition hover:bg-danger-500/10 hover:text-danger-400"
                        aria-label={t('cart.remove')}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>

                      <div className="flex items-center rounded-lg border border-ink-600 bg-ink-900">
                        <button
                          type="button"
                          className="px-2.5 py-1.5 text-ink-300 hover:text-white"
                          onClick={() => void setQuantity(line.product_id, line.quantity - 1)}
                          aria-label="Decrease"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-8 text-center text-sm font-semibold">{line.quantity}</span>
                        <button
                          type="button"
                          className="px-2.5 py-1.5 text-ink-300 hover:text-white"
                          onClick={() =>
                            void setQuantity(
                              line.product_id,
                              Math.min(product.quantity || 1, line.quantity + 1),
                            )
                          }
                          aria-label="Increase"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex justify-between border-t border-ink-700/70 pt-3 text-sm">
                    <span className="text-ink-400">
                      {t('common.qty')}: {line.quantity}
                    </span>
                    <span className="font-semibold text-white">
                      {money(product.price_usd * line.quantity)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>

          <aside className="card p-5 lg:sticky lg:top-32">
            <h2 className="text-base font-semibold text-white">{t('checkout.orderSummary')}</h2>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-ink-400">{t('common.subtotal')}</dt>
                <dd className="font-semibold text-white">{money(subtotalUsd)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-400">{t('common.commission')} ({commissionRate}%)</dt>
                <dd className="text-ink-400">paid by seller</dd>
              </div>
              <div className="flex justify-between border-t border-ink-700 pt-2.5">
                <dt className="font-semibold text-white">{t('common.total')}</dt>
                <dd className="font-display text-lg font-bold text-gold-400">{money(subtotalUsd)}</dd>
              </div>
            </dl>

            <button type="button" className="btn-primary mt-4 w-full py-3" onClick={checkout}>
              {t('cart.checkout')} <ArrowRight className="h-4 w-4" />
            </button>
            <Link to="/browse" className="btn-ghost mt-2 w-full">
              {t('home.browseAll')}
            </Link>

            <p className="mt-4 flex items-start gap-2 text-xs text-ink-500">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ok-400" />
              {t('checkout.secureNote')}
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}
