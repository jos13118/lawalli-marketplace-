import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Gamepad2,
  Trophy,
  Crosshair,
  Flame,
  Swords,
  Blocks,
  Joystick,
  Coins,
  Search,
  Wallet,
  PackageCheck,
  Star,
  ShieldCheck,
  Globe2,
  BadgeCheck,
  LifeBuoy,
  ArrowRight,
  Zap,
} from 'lucide-react';
import { api } from '../lib/api';
import { useSettings } from '../context/SettingsContext';
import { useI18n } from '../lib/i18n';
import { ProductGrid } from '../components/product/ProductCard';
import { EmptyState, ProductSkeleton } from '../components/ui/Feedback';
import { SectionHeading } from '../components/ui/Widgets';

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Gamepad2,
  Trophy,
  Crosshair,
  Flame,
  Swords,
  Blocks,
  Joystick,
  Coins,
};

const HOW = [
  { icon: Search, titleKey: 'home.how1Title', textKey: 'home.how1Text' },
  { icon: Wallet, titleKey: 'home.how2Title', textKey: 'home.how2Text' },
  { icon: PackageCheck, titleKey: 'home.how3Title', textKey: 'home.how3Text' },
  { icon: Star, titleKey: 'home.how4Title', textKey: 'home.how4Text' },
];

const WHY = [
  { icon: ShieldCheck, titleKey: 'home.why1Title', textKey: 'home.why1Text' },
  { icon: Globe2, titleKey: 'home.why2Title', textKey: 'home.why2Text' },
  { icon: BadgeCheck, titleKey: 'home.why3Title', textKey: 'home.why3Text' },
  { icon: LifeBuoy, titleKey: 'home.why4Title', textKey: 'home.why4Text' },
];

export default function Home() {
  const { t } = useI18n();
  const { home, money, commissionRate, platform } = useSettings();
  const [featured, setFeatured] = useState<Awaited<ReturnType<typeof api.products.list>>['items']>([]);
  const [categories, setCategories] = useState<Awaited<ReturnType<typeof api.categories.list>>>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [products, cats, all] = await Promise.all([
          api.products.list({ featured: true, limit: 8 }),
          api.categories.list(),
          api.products.list({ limit: 200, allStatuses: true }),
        ]);
        if (cancelled) return;
        setFeatured(products.items);
        setCategories(cats);
        const tally: Record<string, number> = {};
        for (const p of all.items) {
          if (p.status !== 'active') continue;
          const key = String(p.category_id ?? '');
          tally[key] = (tally[key] ?? 0) + 1;
        }
        setCounts(tally);
      } catch {
        /* the storefront still renders with defaults */
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const commissionExample = useMemo(() => {
    const sale = 100;
    const cut = Math.round(sale * commissionRate) / 100;
    return { sale, cut, keep: Math.round((sale - cut) * 100) / 100 };
  }, [commissionRate]);

  return (
    <div>
      {/* ------------------------------------------------------------------ HERO */}
      <section className="relative overflow-hidden border-b border-ink-700/60 bg-grid-fade">
        <div className="pointer-events-none absolute -right-20 top-10 h-72 w-72 rounded-full bg-gold-500/10 blur-3xl" />
        <div className="pointer-events-none absolute -left-16 bottom-0 h-64 w-64 rounded-full bg-volt-500/10 blur-3xl" />

        <div className="container-app relative py-14 sm:py-20 lg:py-24">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-gold-500/40 bg-gold-500/10 px-3.5 py-1.5 text-xs font-bold tracking-[0.16em] text-gold-300 animate-fade-up">
              <Zap className="h-3.5 w-3.5" /> {t('home.tagline')}
            </span>

            <h1
              className="mt-5 font-display text-4xl font-bold leading-[1.05] text-white sm:text-5xl lg:text-6xl animate-fade-up"
              style={{ animationDelay: '60ms' }}
            >
              {home.hero_title.split(' ').slice(0, -1).join(' ')}{' '}
              <span className="text-gradient">{home.hero_title.split(' ').slice(-1)}</span>
            </h1>

            <p
              className="mt-5 max-w-2xl text-base leading-relaxed text-ink-300 sm:text-lg animate-fade-up"
              style={{ animationDelay: '120ms' }}
            >
              {home.hero_subtitle}
            </p>

            <div
              className="mt-8 flex flex-col gap-3 sm:flex-row animate-fade-up"
              style={{ animationDelay: '180ms' }}
            >
              <Link to="/browse" className="btn-primary px-6 py-3.5 text-base">
                {home.hero_cta_buy} <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/sell" className="btn-secondary px-6 py-3.5 text-base">
                {home.hero_cta_sell}
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-ink-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-ok-400" /> Escrow protected
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Globe2 className="h-4 w-4 text-volt-400" /> 190+ countries
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Star className="h-4 w-4 text-gold-400" /> Verified sellers only
              </span>
            </div>
          </div>

          {/* stats */}
          <div className="mt-12 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {home.stats.map((stat, index) => (
              <div
                key={stat.label}
                className="card p-4 animate-fade-up"
                style={{ animationDelay: `${220 + index * 60}ms` }}
              >
                <p className="font-display text-2xl font-bold text-white sm:text-3xl">{stat.value}</p>
                <p className="mt-1 text-xs font-medium uppercase tracking-wider text-ink-400">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* -------------------------------------------------------------- CATEGORIES */}
      <section className="container-app py-12 sm:py-16">
        <SectionHeading
          title={t('home.categoriesTitle')}
          subtitle={t('home.categoriesSub')}
          action={
            <Link to="/categories" className="btn-ghost text-sm">
              {t('common.viewAll')} <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {categories.map((category, index) => {
            const Icon = ICONS[category.icon ?? ''] ?? Gamepad2;
            const count =
              counts[category.id] ??
              counts[category.slug] ??
              0;
            return (
              <Link
                key={category.id}
                to={`/browse?category=${category.slug}`}
                className="card card-hover group flex flex-col gap-3 p-4 animate-fade-up"
                style={{ animationDelay: `${index * 40}ms` }}
              >
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-gold-500/30 bg-gold-500/10 text-gold-400 transition group-hover:bg-gold-500 group-hover:text-ink-950">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-white group-hover:text-gold-300">
                    {category.name}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-400">
                    {count > 0 ? `${count} ${t('nav.browse').toLowerCase()}` : t('product.inStock')}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* --------------------------------------------------------------- FEATURED */}
      <section className="container-app pb-4">
        <SectionHeading
          title={t('home.featured')}
          subtitle={t('home.featuredSub')}
          action={
            <Link to="/browse" className="btn-secondary text-sm">
              {t('home.browseAll')}
            </Link>
          }
        />
        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <ProductSkeleton key={i} />
            ))}
          </div>
        ) : featured.length ? (
          <ProductGrid products={featured} />
        ) : (
          <EmptyState
            title={t('common.noResults')}
            subtitle={t('cart.emptySub')}
            action={
              <Link to="/browse" className="btn-primary mt-1">
                {t('home.browseAll')}
              </Link>
            }
          />
        )}
      </section>

      {/* ------------------------------------------------------------- HOW IT WORKS */}
      <section className="mt-12 border-y border-ink-700/60 bg-ink-900/50 py-14">
        <div className="container-app">
          <SectionHeading title={t('home.how')} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {HOW.map((step, index) => {
              const Icon = step.icon;
              return (
                <div key={step.titleKey} className="card relative p-5">
                  <span className="absolute right-4 top-3 font-display text-4xl font-bold text-ink-800">
                    {index + 1}
                  </span>
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-volt-500/30 bg-volt-500/10 text-volt-400">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 text-base font-semibold text-white">{t(step.titleKey)}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-400">{t(step.textKey)}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- WHY US */}
      <section className="container-app py-14">
        <SectionHeading title={t('home.why')} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {WHY.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.titleKey} className="card p-5">
                <Icon className="h-6 w-6 text-gold-400" />
                <h3 className="mt-3 text-base font-semibold text-white">{t(item.titleKey)}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-400">{t(item.textKey)}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* ------------------------------------------------------------- SELLER CTA */}
      <section className="container-app pb-6">
        <div className="card relative overflow-hidden border-gold-500/30 p-6 sm:p-10">
          <div className="pointer-events-none absolute -right-10 -top-10 h-52 w-52 rounded-full bg-gold-500/15 blur-3xl" />
          <div className="relative grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-center">
            <div>
              <h2 className="text-2xl font-bold text-white sm:text-3xl">{t('home.sellersCta')}</h2>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-300 sm:text-base">
                {t('home.sellersCtaText')}
              </p>
              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                <Link to="/sell" className="btn-primary px-5 py-3">
                  {t('home.startSelling')} <ArrowRight className="h-4 w-4" />
                </Link>
                <Link to="/browse" className="btn-secondary px-5 py-3">
                  {t('home.browseAll')}
                </Link>
              </div>
            </div>

            <div className="rounded-xl border border-ink-600 bg-ink-900/80 p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-400">
                {t('admin.commission')}
              </p>
              <div className="mt-3 space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-ink-300">Sale price</span>
                  <span className="font-semibold text-white">{money(commissionExample.sale)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-ink-300">
                    Platform commission ({commissionRate}%)
                  </span>
                  <span className="font-semibold text-gold-400">−{money(commissionExample.cut)}</span>
                </div>
                <div className="flex items-center justify-between border-t border-ink-700 pt-2">
                  <span className="text-ink-300">Seller earnings</span>
                  <span className="font-semibold text-ok-400">{money(commissionExample.keep)}</span>
                </div>
              </div>
              <p className="mt-3 text-xs text-ink-500">
                {platform.name} — {t('footer.madeIn')}
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
