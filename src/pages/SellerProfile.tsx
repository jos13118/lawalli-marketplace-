import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MessageCircle, MapPin, CalendarDays, PackageSearch, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../lib/i18n';
import { countryFlag, countryName } from '../lib/countries';
import { EmptyState, LoadingBlock } from '../components/ui/Feedback';
import { Avatar, Rating, SectionHeading, StatCard, Tabs } from '../components/ui/Widgets';
import { Badge } from '../components/ui/Badge';
import { ProductGrid } from '../components/product/ProductCard';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../context/ToastContext';
import type { Product, Profile, Review } from '../types';

export default function SellerProfile() {
  const { username = '' } = useParams();
  const { t } = useI18n();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('listings');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const found = await api.profile.byUsername(username);
        if (cancelled) return;
        if (
          !found ||
          (found.seller_status !== 'approved' &&
            found.seller_status !== 'pending' &&
            found.role !== 'admin')
        ) {
          setProfile(null);
          return;
        }
        setProfile(found);
        const [items, reviewList] = await Promise.all([
          api.products.list({ sellerId: found.id, limit: 24 }),
          api.reviews.forSeller(found.id),
        ]);
        if (cancelled) return;
        setProducts(items.items);
        setReviews(reviewList);
      } catch {
        if (!cancelled) setProfile(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [username]);

  const message = async () => {
    if (!profile) return;
    if (!user) {
      navigate('/login', { state: { from: `/seller/${username}` } });
      return;
    }
    try {
      const conversationId = await api.messages.open(profile.id);
      navigate(`/messages?c=${conversationId}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    }
  };

  if (loading) return <div className="container-app py-8"><LoadingBlock /></div>;

  if (!profile) {
    return (
      <div className="container-app py-16">
        <EmptyState
          icon={<PackageSearch className="h-6 w-6" />}
          title="Seller not found"
          subtitle="This seller profile does not exist or is not verified yet."
          action={
            <Link to="/browse" className="btn-primary mt-1">
              {t('home.browseAll')}
            </Link>
          }
        />
      </div>
    );
  }

  const displayName = profile.display_name || profile.username;

  return (
    <div className="container-app py-8">
      {/* hero */}
      <div className="card relative overflow-hidden p-6">
        <div className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-gold-500/10 blur-3xl" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <Avatar name={displayName} url={profile.avatar_url} size="lg" verified={profile.is_verified} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-white">{displayName}</h1>
              {profile.is_verified && <Badge tone="volt"><ShieldCheck className="h-3 w-3" /> {t('product.verified')}</Badge>}
              <Badge tone="gold">{profile.seller_status}</Badge>
            </div>
            <p className="mt-1 text-sm text-ink-400">@{profile.username}</p>
            {profile.bio && <p className="mt-2 max-w-2xl text-sm text-ink-300">{profile.bio}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-ink-400">
              <Rating value={profile.rating_avg} count={profile.rating_count} />
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4" /> {countryFlag(profile.country)} {countryName(profile.country) || 'Worldwide'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-4 w-4" />
                {new Date(profile.created_at).toLocaleDateString()}
              </span>
            </div>
          </div>
          <button type="button" className="btn-primary self-start px-5 py-3" onClick={message}>
            <MessageCircle className="h-4 w-4" /> {t('product.contactSeller')}
          </button>
        </div>

        <div className="relative mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label={t('seller.sales')} value={profile.total_sales} />
          <StatCard label={t('product.reviews')} value={profile.rating_count} />
          <StatCard label="Rating" value={profile.rating_avg.toFixed(1)} tone="gold" />
          <StatCard label={t('common.status')} value={profile.seller_status} tone="ok" />
        </div>
      </div>

      <div className="mt-6">
        <Tabs
          tabs={[
            { id: 'listings', label: `${t('seller.listings')} (${products.length})` },
            { id: 'reviews', label: `${t('product.reviews')} (${reviews.length})` },
          ]}
          active={tab}
          onChange={setTab}
          className="mb-5 inline-flex"
        />
      </div>

      {tab === 'listings' ? (
        products.length ? (
          <ProductGrid products={products} />
        ) : (
          <EmptyState title={t('seller.noListings')} subtitle={t('seller.noListingsSub')} />
        )
      ) : reviews.length ? (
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
              <p className="mt-3 text-sm text-ink-300">{review.comment}</p>
              {review.reply && (
                <div className="mt-3 rounded-lg border-l-2 border-gold-500 bg-ink-900/70 p-3 text-sm text-ink-300">
                  <span className="text-xs font-bold uppercase text-gold-400">Seller reply</span>
                  <p className="mt-1">{review.reply}</p>
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title={t('product.noReviews')} />
      )}
    </div>
  );
}
