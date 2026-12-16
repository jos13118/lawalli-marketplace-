import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Zap,
  ShieldCheck,
  MapPin,
  Monitor,
  ShoppingCart,
  MessageCircle,
  ChevronLeft,
  Star,
  PackageSearch,
  CheckCircle2,
  Lock,
  KeyRound,
  Eye,
  Gauge,
  Swords,
  Bot,
  Coins,
} from 'lucide-react';
import { api } from '../lib/api';
import { useSettings } from '../context/SettingsContext';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useI18n } from '../lib/i18n';
import { EmptyState, LoadingBlock, ProductSkeleton } from '../components/ui/Feedback';
import { Avatar, Rating, SectionHeading } from '../components/ui/Widgets';
import { Badge } from '../components/ui/Badge';
import { ProductGrid } from '../components/product/ProductCard';
import { DeliveryModal } from '../components/account/DeliveryModal';
import type { Product, Review } from '../types';

export default function ProductDetail() {
  const { slug = '' } = useParams();
  const { t } = useI18n();
  const { money, commissionRate } = useSettings();
  const { add } = useCart();
  const { user, profile } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [activeImage, setActiveImage] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [similar, setSimilar] = useState<Product[]>([]);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [deliveredOrderId, setDeliveredOrderId] = useState<string | null>(null);
  const [showDelivery, setShowDelivery] = useState(false);

  // has this buyer already paid for this account? then they can re-open it
  useEffect(() => {
    if (!product || !user) {
      setDeliveredOrderId(null);
      return;
    }
    let cancelled = false;
    void api.orders
      .mine()
      .then((orders) => {
        if (cancelled) return;
        const hit = orders.find(
          (o) =>
            ['paid', 'in_delivery', 'delivered', 'completed'].includes(o.status) &&
            (o.order_items ?? []).some((it) => it.product_id === product.id),
        );
        setDeliveredOrderId(hit?.id ?? null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [product, user]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setMissing(false);
    setActiveImage(0);
    setQuantity(1);

    (async () => {
      try {
        const found = await api.products.bySlug(slug);
        if (cancelled) return;
        if (!found) {
          setMissing(true);
          return;
        }
        setProduct(found);
        const [reviewList, related] = await Promise.all([
          api.reviews.forProduct(found.id),
          found.category_id
            ? api.products.list({ category: found.category_id, limit: 5 })
            : Promise.resolve({ items: [] as Product[], count: 0 }),
        ]);
        if (cancelled) return;
        setReviews(reviewList);
        setSimilar(related.items.filter((p) => p.id !== found.id).slice(0, 4));
      } catch {
        if (!cancelled) setMissing(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [slug]);

  const seller = product?.seller;
  const sellerName = useMemo(
    () => seller?.display_name || seller?.username || 'Seller',
    [seller],
  );

  if (loading) {
    return (
      <div className="container-app py-8">
        <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr]">
          <div className="skeleton aspect-[4/3] w-full rounded-2xl" />
          <div className="space-y-4">
            <div className="skeleton h-8 w-3/4" />
            <div className="skeleton h-6 w-1/3" />
            <div className="skeleton h-32 w-full" />
          </div>
        </div>
        <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <ProductSkeleton key={i} />
          ))}
        </div>
      </div>
    );
  }

  if (missing || !product) {
    return (
      <div className="container-app py-16">
        <EmptyState
          icon={<PackageSearch className="h-6 w-6" />}
          title={t('common.noResults')}
          subtitle={t('common.tryAgain')}
          action={
            <Link to="/browse" className="btn-primary mt-1">
              {t('home.browseAll')}
            </Link>
          }
        />
      </div>
    );
  }

  const images = product.images?.length ? product.images : [];
  const inStock = product.quantity > 0 && product.status === 'active';

  const handleAdd = async (buyNow = false) => {
    if (!user) {
      toast.info(t('nav.login') + ' required');
      navigate('/login', { state: { from: `/product/${product.slug}` } });
      return;
    }
    if (!inStock) return;
    setAdding(true);
    try {
      await add(product, quantity);
      toast.success(`${t('common.addToCart')} ✓`);
      if (buyNow) navigate('/cart');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setAdding(false);
    }
  };

  const handleMessage = async () => {
    if (!user || !seller) {
      toast.info(t('nav.login') + ' required');
      navigate('/login', { state: { from: `/product/${product.slug}` } });
      return;
    }
    try {
      const conversationId = await api.messages.open(seller.id, product.id);
      navigate(`/messages?c=${conversationId}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    }
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    setReviewBusy(true);
    try {
      const created = await api.reviews.add({
        product_id: product.id,
        seller_id: product.seller_id,
        order_id: `manual_${Date.now()}`,
        buyer_id: user.id,
        rating: reviewRating,
        comment: reviewComment.trim(),
      });
      setReviews((current) => [created, ...current]);
      setReviewComment('');
      toast.success(t('common.success'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setReviewBusy(false);
    }
  };

  return (
    <div className="container-app py-6 sm:py-8">
      <Link to="/browse" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-400 hover:text-gold-400">
        <ChevronLeft className="h-4 w-4" /> {t('nav.browse')}
      </Link>

      <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr]">
        {/* -------------------------------------------------------------- gallery */}
        <div>
          <div className="card overflow-hidden">
            <div className="aspect-[4/3] bg-ink-900">
              {images[activeImage] ? (
                <img
                  src={images[activeImage]}
                  alt={product.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-ink-500">No image</div>
              )}
            </div>
          </div>
          {images.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1 scrollbar-none">
              {images.map((image, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => setActiveImage(index)}
                  className={`h-16 w-20 shrink-0 overflow-hidden rounded-lg border-2 transition ${
                    index === activeImage ? 'border-gold-500' : 'border-ink-700 opacity-70 hover:opacity-100'
                  }`}
                  aria-label={`Image ${index + 1}`}
                >
                  <img src={image} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* --------------------------------------------------------------- details */}
        <div>
          <div className="flex flex-wrap gap-2">
            {product.category && (
              <Link to={`/browse?category=${product.category.slug}`}>
                <Badge tone="gold">{product.category.name}</Badge>
              </Link>
            )}
            {product.instant_delivery && (
              <Badge tone="volt">
                <Zap className="h-3 w-3" /> {t('product.instant')}
              </Badge>
            )}
            {product.warranty_days > 0 && (
              <Badge tone="ok">
                <ShieldCheck className="h-3 w-3" /> {product.warranty_days} {t('product.days')}{' '}
                {t('product.warranty')}
              </Badge>
            )}
            {product.status === 'sold_out' && <Badge tone="danger">{t('product.soldOut')}</Badge>}
          </div>

          <h1 className="mt-3 text-2xl font-bold leading-tight text-white sm:text-3xl">
            {product.title}
          </h1>

          <div className="mt-2 flex flex-wrap items-center gap-4">
            <Rating value={product.rating_avg} count={product.rating_count} size="md" />
            <span className="text-sm text-ink-400">
              {product.views} {t('product.views')}
            </span>
            {product.sales_count > 0 && (
              <span className="text-sm text-ink-400">
                {product.sales_count} {t('product.sold')}
              </span>
            )}
          </div>

          <div className="mt-5 flex items-end gap-3">
            <p className="font-display text-3xl font-bold text-gold-400">{money(product.price_usd)}</p>
            {product.compare_at_usd && product.compare_at_usd > product.price_usd && (
              <p className="pb-1 text-lg text-ink-500 line-through">{money(product.compare_at_usd)}</p>
            )}
          </div>
          <p className="mt-1 text-xs text-ink-500">
            {t('checkout.secureNote')}
          </p>

          {/* purchase panel */}
          <div className="card mt-5 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center rounded-xl border border-ink-600 bg-ink-900">
                <button
                  type="button"
                  className="px-3 py-2 text-lg text-ink-300 hover:text-white"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                >
                  −
                </button>
                <span className="w-10 text-center text-sm font-semibold">{quantity}</span>
                <button
                  type="button"
                  className="px-3 py-2 text-lg text-ink-300 hover:text-white"
                  onClick={() => setQuantity((q) => Math.min(product.quantity || 1, q + 1))}
                  aria-label="Increase quantity"
                >
                  +
                </button>
              </div>
              <span className="text-sm text-ink-400">
                {product.quantity} {t('product.inStock')}
              </span>
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                className="btn-primary py-3"
                disabled={!inStock || adding}
                onClick={() => handleAdd(false)}
              >
                <ShoppingCart className="h-4 w-4" /> {t('common.addToCart')}
              </button>
              <button
                type="button"
                className="btn-volt py-3"
                disabled={!inStock || adding}
                onClick={() => handleAdd(true)}
              >
                {t('common.buyNow')}
              </button>
            </div>

            <button type="button" className="btn-secondary mt-2 w-full py-3" onClick={handleMessage}>
              <MessageCircle className="h-4 w-4" /> {t('product.contactSeller')}
            </button>
          </div>

          {/* ---------------------------------- account delivery panel */}
          {product.delivery_type === 'account' && (
            <div className="card mt-4 overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b border-ink-700/70 bg-ink-900/70 px-4 py-3">
                <p className="flex items-center gap-2 text-sm font-semibold text-white">
                  <KeyRound className="h-4 w-4 text-gold-400" /> {t('product.accountDelivery')}
                </p>
                <Badge tone={product.has_credentials ? 'ok' : 'neutral'}>
                  <Lock className="h-3.5 w-3.5" />
                  {product.has_credentials
                    ? t('product.credentialsBadge')
                    : t('ld.hidden')}
                </Badge>
              </div>

              <div className="space-y-3 px-4 py-4">
                {/* eFootball-only ranking, if the seller filled it in */}
                {(product.efootball_rating != null ||
                  product.division_pvp != null ||
                  product.division_ai != null ||
                  product.coin_amount != null ||
                  product.stock_name) && (
                  <dl className="grid grid-cols-2 gap-2 text-sm">
                    {product.coin_amount != null && (
                      <div className="flex items-center gap-2 rounded-lg border border-ink-700 bg-ink-900/60 px-3 py-2">
                        <Coins className="h-4 w-4 shrink-0 text-gold-400" />
                        <dt className="sr-only">{t('ld.coinAmount')}</dt>
                        <dd className="truncate text-ink-200">
                          <span className="text-ink-500">{t('ld.coinAmount')} </span>
                          <span className="font-semibold text-gold-300">
                            {product.coin_amount.toLocaleString()}
                          </span>
                        </dd>
                      </div>
                    )}
                    {product.efootball_rating != null && (
                      <div className="flex items-center gap-2 rounded-lg border border-ink-700 bg-ink-900/60 px-3 py-2">
                        <Gauge className="h-4 w-4 shrink-0 text-volt-400" />
                        <dt className="sr-only">{t('ld.rating')}</dt>
                        <dd className="truncate text-ink-200">
                          <span className="text-ink-500">{t('ld.rating')} </span>
                          <span className="font-semibold text-gold-300">
                            {product.efootball_rating}
                          </span>
                        </dd>
                      </div>
                    )}
                    {product.division_pvp != null && (
                      <div className="flex items-center gap-2 rounded-lg border border-ink-700 bg-ink-900/60 px-3 py-2">
                        <Swords className="h-4 w-4 shrink-0 text-volt-400" />
                        <dt className="sr-only">{t('efb.pvpShort')}</dt>
                        <dd className="truncate text-ink-200">
                          <span className="text-ink-500">{t('efb.pvpShort')} </span>
                          <span className="font-semibold text-white">
                            {t('efb.divisionCol')} {product.division_pvp}
                          </span>
                        </dd>
                      </div>
                    )}
                    {product.division_ai != null && (
                      <div className="flex items-center gap-2 rounded-lg border border-ink-700 bg-ink-900/60 px-3 py-2">
                        <Bot className="h-4 w-4 shrink-0 text-gold-400" />
                        <dt className="sr-only">{t('efb.aiShort')}</dt>
                        <dd className="truncate text-ink-200">
                          <span className="text-ink-500">{t('efb.aiShort')} </span>
                          <span className="font-semibold text-white">
                            {t('efb.divisionCol')} {product.division_ai}
                          </span>
                        </dd>
                      </div>
                    )}
                    {product.stock_name && (
                      <div className="col-span-2 flex items-center gap-2 rounded-lg border border-ink-700 bg-ink-900/60 px-3 py-2">
                        <PackageSearch className="h-4 w-4 shrink-0 text-volt-400" />
                        <dt className="sr-only">{t('ld.stockName')}</dt>
                        <dd className="truncate text-ink-200">
                          <span className="text-ink-500">{t('ld.stockName')} </span>
                          <span className="font-semibold text-white">{product.stock_name}</span>
                        </dd>
                      </div>
                    )}
                  </dl>
                )}

                {product.has_credentials ? (
                  <>
                    <p className="flex items-start gap-2 rounded-xl border border-ok-500/30 bg-ok-500/10 px-3.5 py-3 text-xs leading-relaxed text-ok-300">
                      <Eye className="mt-0.5 h-4 w-4 shrink-0" />
                      {t('product.credentialsHidden')}
                    </p>
                    {deliveredOrderId && (
                      <button
                        type="button"
                        className="btn-primary w-full py-3"
                        onClick={() => setShowDelivery(true)}
                      >
                        <KeyRound className="h-4 w-4" /> {t('product.viewDelivered')}
                      </button>
                    )}
                  </>
                ) : (
                  <p className="text-xs leading-relaxed text-ink-500">{t('ld.autoDeliver')}</p>
                )}
              </div>
            </div>
          )}

          {/* seller card */}
          {seller && (
            <Link
              to={`/seller/${seller.username}`}
              className="card card-hover mt-4 flex items-center gap-3 p-4"
            >
              <Avatar name={sellerName} url={seller.avatar_url} size="lg" verified={seller.is_verified} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 font-semibold text-white">
                  {sellerName}
                  {seller.is_verified && (
                    <Badge tone="volt">{t('product.verified')}</Badge>
                  )}
                </p>
                <p className="text-sm text-ink-400">
                  @{seller.username} · {seller.total_sales} {t('seller.sales').toLowerCase()}
                </p>
                <div className="mt-0.5">
                  <Rating value={seller.rating_avg} count={seller.rating_count} />
                </div>
              </div>
            </Link>
          )}

          {/* quick specs */}
          <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
            <div className="flex items-center gap-2 rounded-lg border border-ink-700 bg-ink-900/60 px-3 py-2">
              <MapPin className="h-4 w-4 text-volt-400" />
              <dt className="sr-only">{t('product.region')}</dt>
              <dd className="truncate text-ink-200">{product.region ?? 'Worldwide'}</dd>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-ink-700 bg-ink-900/60 px-3 py-2">
              <Monitor className="h-4 w-4 text-volt-400" />
              <dt className="sr-only">{t('product.platform')}</dt>
              <dd className="truncate text-ink-200">{product.platform ?? 'Any'}</dd>
            </div>
          </dl>
        </div>
      </div>

      {/* ---------------------------------------------------------- description */}
      <div className="mt-10 grid gap-8 lg:grid-cols-[1.1fr_1fr]">
        <section className="card p-5">
          <h2 className="text-lg font-semibold text-white">{t('product.description')}</h2>
          <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink-300">
            {product.description}
          </p>
        </section>

        <section className="card p-5">
          <h2 className="text-lg font-semibold text-white">Details</h2>
          <table className="mt-3 w-full text-sm">
            <tbody>
              {Object.entries(product.attributes ?? {}).map(([key, value]) => (
                <tr key={key} className="border-b border-ink-700/60 last:border-0">
                  <th scope="row" className="py-2 text-left font-medium text-ink-400">
                    {key}
                  </th>
                  <td className="py-2 text-right text-ink-100">{String(value)}</td>
                </tr>
              ))}
              <tr className="border-b border-ink-700/60 last:border-0">
                <th scope="row" className="py-2 text-left font-medium text-ink-400">
                  {t('admin.commission')}
                </th>
                <td className="py-2 text-right text-ink-100">{commissionRate}% (paid by seller)</td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>

      {/* -------------------------------------------------------------- reviews */}
      <section className="mt-10">
        <SectionHeading title={`${t('product.reviews')} (${reviews.length})`} />

        {user && (
          <form onSubmit={submitReview} className="card mb-5 p-4">
            <p className="mb-2 text-sm font-semibold text-white">{t('orders.leaveReview')}</p>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setReviewRating(star)}
                  aria-label={`${star} stars`}
                  className="p-0.5"
                >
                  <Star
                    className={`h-6 w-6 transition ${
                      star <= reviewRating
                        ? 'fill-gold-400 text-gold-400'
                        : 'fill-ink-700 text-ink-700 hover:fill-ink-600'
                    }`}
                  />
                </button>
              ))}
            </div>
            <textarea
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              rows={3}
              required
              placeholder="Share your experience with this seller…"
              className="input mt-3"
            />
            <div className="mt-2 flex items-center gap-3">
              <button type="submit" className="btn-primary" disabled={reviewBusy}>
                {reviewBusy ? t('common.saving') : t('common.submit')}
              </button>
              <p className="text-xs text-ink-500">
                Reviews require a completed order on this account.
              </p>
            </div>
          </form>
        )}

        {reviews.length === 0 ? (
          <EmptyState title={t('product.noReviews')} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {reviews.map((review) => (
              <article key={review.id} className="card p-4">
                <div className="flex items-center gap-3">
                  <Avatar
                    name={review.buyer?.display_name || review.buyer?.username || 'Buyer'}
                    url={review.buyer?.avatar_url}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">
                      {review.buyer?.display_name || review.buyer?.username || 'Buyer'}
                    </p>
                    <p className="text-xs text-ink-500">
                      {new Date(review.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <Rating value={review.rating} />
                </div>
                <p className="mt-3 text-sm leading-relaxed text-ink-300">{review.comment}</p>
                {review.reply && (
                  <div className="mt-3 rounded-lg border-l-2 border-gold-500 bg-ink-900/70 p-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-gold-400">
                      Seller reply
                    </p>
                    <p className="mt-1 text-sm text-ink-300">{review.reply}</p>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* --------------------------------------------------------------- similar */}
      {similar.length > 0 && (
        <section className="mt-12">
          <SectionHeading title={t('product.similar')} />
          <ProductGrid products={similar} />
        </section>
      )}

      <div className="mt-8 flex items-center gap-2 text-xs text-ink-500">
        <CheckCircle2 className="h-4 w-4 text-ok-400" />
        {t('checkout.secureNote')}
      </div>

      {deliveredOrderId && (
        <DeliveryModal
          open={showDelivery}
          onClose={() => setShowDelivery(false)}
          orderId={deliveredOrderId}
        />
      )}
    </div>
  );
}
