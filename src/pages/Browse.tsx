import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Search, SlidersHorizontal, X, PackageSearch } from 'lucide-react';
import { api, ProductFilters } from '../lib/api';
import { useSettings } from '../context/SettingsContext';
import { useI18n } from '../lib/i18n';
import { ProductGrid } from '../components/product/ProductCard';
import { EmptyState, ProductSkeleton } from '../components/ui/Feedback';
import { Pagination, SectionHeading } from '../components/ui/Widgets';
import { Badge } from '../components/ui/Badge';
import type { Category, Product } from '../types';

const PAGE_SIZE = 24;
const SORTS = ['newest', 'price_low', 'price_high', 'top_rated'] as const;

/** eFootball rating bands — the only rating system on the marketplace. */
const RATING_BANDS = [
  { id: '2250', label: '2250 – 2499', min: 2250, max: 2499 },
  { id: '2500', label: '2500 – 2799', min: 2500, max: 2799 },
  { id: '2800', label: '2800 – 3099', min: 2800, max: 3099 },
  { id: '3100', label: '3100 – 3400', min: 3100, max: 3400 },
];

/** Division 10 → Division 1, ordered the way buyers read it. */
const DIVISION_OPTIONS = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];

export default function Browse() {
  const { t } = useI18n();
  const { money } = useSettings();
  const [params, setParams] = useSearchParams();

  const q = params.get('q') ?? '';
  const categorySlug = params.get('category') ?? '';
  const min = params.get('min') ?? '';
  const max = params.get('max') ?? '';
  const sort = (params.get('sort') ?? 'newest') as (typeof SORTS)[number];
  const page = Math.max(1, Number(params.get('page') ?? 1));
  const ratingBand = params.get('rating') ?? '';
  const pvpDivision = Number(params.get('pvp') ?? 0) || 0;
  const aiDivision = Number(params.get('ai') ?? 0) || 0;

  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);

  const [draftMin, setDraftMin] = useState(min);
  const [draftMax, setDraftMax] = useState(max);
  useEffect(() => setDraftMin(min), [min]);
  useEffect(() => setDraftMax(max), [max]);

  useEffect(() => {
    void api.categories.list().then(setCategories).catch(() => setCategories([]));
  }, []);

  const categoryId = useMemo(() => {
    if (!categorySlug) return undefined;
    return categories.find((c) => c.slug === categorySlug)?.id;
  }, [categorySlug, categories]);

  const activeCategory = categories.find((c) => c.slug === categorySlug);
  const activeBand = RATING_BANDS.find((b) => b.id === ratingBand) ?? null;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    const filters: ProductFilters = {
      q: q || undefined,
      category: categoryId,
      minPrice: min ? Number(min) : undefined,
      maxPrice: max ? Number(max) : undefined,
      minRating: activeBand?.min,
      maxRating: activeBand?.max,
      divisionPvp: pvpDivision || undefined,
      divisionAi: aiDivision || undefined,
      sort,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    };

    (async () => {
      try {
        const result = await api.products.list(filters);
        if (cancelled) return;
        setItems(result.items);
        setTotal(result.count);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : t('common.error'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [q, categoryId, min, max, sort, page, activeBand, pvpDivision, aiDivision, t]);

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) {
      if (value === null || value === '') next.delete(key);
      else next.set(key, value);
    }
    if (!('page' in patch)) next.delete('page');
    setParams(next);
  };

  const applyPrice = (e: React.FormEvent) => {
    e.preventDefault();
    update({ min: draftMin || null, max: draftMax || null });
  };

  const clearAll = () => setParams(new URLSearchParams());
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilters = Boolean(
    q || categorySlug || min || max || ratingBand || pvpDivision || aiDivision,
  );

  return (
    <div className="container-app py-8">
      <SectionHeading
        title={activeCategory ? activeCategory.name : t('nav.browse')}
        subtitle={
          activeCategory?.description ??
          t('home.categoriesSub')
        }
        action={
          <button
            type="button"
            className="btn-secondary lg:hidden"
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
          >
            <SlidersHorizontal className="h-4 w-4" /> {t('common.filters')}
          </button>
        }
      />

      {/* search bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const value = (e.currentTarget.elements.namedItem('q') as HTMLInputElement).value;
          update({ q: value || null });
        }}
        className="mb-5"
        role="search"
      >
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <input
            name="q"
            defaultValue={q}
            key={`search-${q}`}
            placeholder={t('common.search_ph')}
            className="input pl-10 pr-24"
          />
          <button type="submit" className="btn-primary absolute right-1.5 top-1/2 -translate-y-1/2 px-3 py-1.5 text-xs">
            {t('common.search')}
          </button>
        </div>
      </form>

      {/* active filter chips */}
      {hasFilters && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          {q && (
            <button type="button" className="chip chip-active" onClick={() => update({ q: null })}>
              “{q}” <X className="h-3 w-3" />
            </button>
          )}
          {activeCategory && (
            <button type="button" className="chip chip-active" onClick={() => update({ category: null })}>
              {activeCategory.name} <X className="h-3 w-3" />
            </button>
          )}
          {(min || max) && (
            <button type="button" className="chip chip-active" onClick={() => update({ min: null, max: null })}>
              {min ? money(Number(min)) : '$0'} – {max ? money(Number(max)) : '∞'} <X className="h-3 w-3" />
            </button>
          )}
          {activeBand && (
            <button type="button" className="chip chip-active" onClick={() => update({ rating: null })}>
              ★ {activeBand.label} <X className="h-3 w-3" />
            </button>
          )}
          {pvpDivision > 0 && (
            <button type="button" className="chip chip-active" onClick={() => update({ pvp: null })}>
              {t('efb.pvpShort')} · {t('efb.divisionCol')} {pvpDivision} <X className="h-3 w-3" />
            </button>
          )}
          {aiDivision > 0 && (
            <button type="button" className="chip chip-active" onClick={() => update({ ai: null })}>
              {t('efb.aiShort')} · {t('efb.divisionCol')} {aiDivision} <X className="h-3 w-3" />
            </button>
          )}
          <button type="button" className="chip" onClick={clearAll}>
            {t('common.reset')}
          </button>
          <span className="ml-auto text-sm text-ink-400">
            {loading ? '…' : `${total} ${total === 1 ? 'result' : 'results'}`}
          </span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        {/* ---------------------------------------------------------------- filters */}
        <aside className={`${showFilters ? 'block' : 'hidden'} lg:block`}>
          <div className="space-y-5 lg:sticky lg:top-32">
            <div className="card p-4">
              <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-ink-400">
                {t('common.category')}
              </h3>
              <ul className="space-y-1">
                <li>
                  <button
                    type="button"
                    onClick={() => update({ category: null })}
                    className={`w-full rounded-lg px-2.5 py-2 text-left text-sm transition ${
                      !categorySlug ? 'bg-gold-500/15 font-semibold text-gold-300' : 'text-ink-300 hover:bg-ink-800'
                    }`}
                  >
                    {t('common.allCategories')}
                  </button>
                </li>
                {categories.map((category) => (
                  <li key={category.id}>
                    <button
                      type="button"
                      onClick={() => update({ category: category.slug })}
                      className={`w-full rounded-lg px-2.5 py-2 text-left text-sm transition ${
                        categorySlug === category.slug
                          ? 'bg-gold-500/15 font-semibold text-gold-300'
                          : 'text-ink-300 hover:bg-ink-800'
                      }`}
                    >
                      {category.name}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* ------------------------------------ eFootball ranking */}
            {categorySlug === 'efootball' && (
              <div className="card p-4">
                <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-ink-400">
                  {t('filter.rank')}
                </h3>

                <label className="label" htmlFor="filter-rating">
                  {t('ld.rating')}
                </label>
                <select
                  id="filter-rating"
                  className="input py-2 text-sm"
                  value={ratingBand}
                  onChange={(e) => update({ rating: e.target.value || null })}
                >
                  <option value="">{t('filter.anyRating')}</option>
                  {RATING_BANDS.map((band) => (
                    <option key={band.id} value={band.id}>
                      {band.label}
                    </option>
                  ))}
                </select>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div>
                    <label className="label" htmlFor="filter-pvp">
                      {t('efb.pvpShort')}
                    </label>
                    <select
                      id="filter-pvp"
                      className="input py-2 text-sm"
                      value={pvpDivision || ''}
                      onChange={(e) => update({ pvp: e.target.value || null })}
                    >
                      <option value="">{t('filter.anyDivision')}</option>
                      {DIVISION_OPTIONS.map((n) => (
                        <option key={n} value={n}>
                          {t('efb.divisionCol')} {n}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label" htmlFor="filter-ai">
                      {t('efb.aiShort')}
                    </label>
                    <select
                      id="filter-ai"
                      className="input py-2 text-sm"
                      value={aiDivision || ''}
                      onChange={(e) => update({ ai: e.target.value || null })}
                    >
                      <option value="">{t('filter.anyDivision')}</option>
                      {DIVISION_OPTIONS.map((n) => (
                        <option key={n} value={n}>
                          {t('efb.divisionCol')} {n}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-ink-500">
                  {t('filter.efootballOnly')}
                </p>
              </div>
            )}

            <form onSubmit={applyPrice} className="card p-4">
              <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-ink-400">
                {t('common.price')}
              </h3>
              <div className="flex items-center gap-2">
                <input
                  inputMode="decimal"
                  value={draftMin}
                  onChange={(e) => setDraftMin(e.target.value)}
                  placeholder="0"
                  aria-label="Minimum price"
                  className="input py-2 text-sm"
                />
                <span className="text-ink-500">–</span>
                <input
                  inputMode="decimal"
                  value={draftMax}
                  onChange={(e) => setDraftMax(e.target.value)}
                  placeholder="1000"
                  aria-label="Maximum price"
                  className="input py-2 text-sm"
                />
              </div>
              <div className="mt-3 flex gap-2">
                <button type="submit" className="btn-primary flex-1 py-2 text-xs">
                  {t('common.apply')}
                </button>
                <button
                  type="button"
                  className="btn-ghost py-2 text-xs"
                  onClick={() => {
                    setDraftMin('');
                    setDraftMax('');
                    update({ min: null, max: null });
                  }}
                >
                  {t('common.reset')}
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {[10, 25, 50, 100].map((value) => (
                  <button
                    key={value}
                    type="button"
                    className="chip"
                    onClick={() => update({ min: null, max: String(value) })}
                  >
                    &lt; {money(value)}
                  </button>
                ))}
              </div>
            </form>
          </div>
        </aside>

        {/* ---------------------------------------------------------------- results */}
        <section>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {SORTS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => update({ sort: option })}
                  className={`chip ${sort === option ? 'chip-active' : ''}`}
                >
                  {t(
                    option === 'newest'
                      ? 'common.newest'
                      : option === 'price_low'
                        ? 'common.priceLow'
                        : option === 'price_high'
                          ? 'common.priceHigh'
                          : 'common.topRated',
                  )}
                </button>
              ))}
            </div>
            {!loading && total > 0 && (
              <span className="text-sm text-ink-400">
                {t('common.total')}: {total}
              </span>
            )}
          </div>

          {loading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <ProductSkeleton key={i} />
              ))}
            </div>
          ) : error ? (
            <EmptyState
              title={t('common.error')}
              subtitle={error}
              action={
                <button type="button" className="btn-secondary mt-1" onClick={() => update({})}>
                  {t('common.reset')}
                </button>
              }
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon={<PackageSearch className="h-6 w-6" />}
              title={t('common.noResults')}
              subtitle={t('common.tryAgain')}
              action={
                <div className="mt-1 flex gap-2">
                  <button type="button" className="btn-secondary" onClick={clearAll}>
                    {t('common.reset')}
                  </button>
                  <Link to="/categories" className="btn-primary">
                    {t('common.categories')}
                  </Link>
                </div>
              }
            />
          ) : (
            <>
              <ProductGrid products={items} />
              <Pagination page={page} pageCount={pageCount} onChange={(n) => update({ page: String(n) })} />
            </>
          )}
        </section>
      </div>
    </div>
  );
}
