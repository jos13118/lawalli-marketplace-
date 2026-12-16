import React, { useEffect, useState } from 'react';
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
  ArrowRight,
} from 'lucide-react';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { SectionHeading } from '../components/ui/Widgets';
import { LoadingBlock } from '../components/ui/Feedback';
import type { Category } from '../types';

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

export default function Categories() {
  const { t } = useI18n();
  const [categories, setCategories] = useState<Category[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [cats, products] = await Promise.all([
          api.categories.list(),
          api.products.list({ limit: 300, allStatuses: true }),
        ]);
        if (cancelled) return;
        setCategories(cats);
        const tally: Record<string, number> = {};
        for (const p of products.items) {
          if (p.status !== 'active') continue;
          const key = String(p.category_id ?? '');
          tally[key] = (tally[key] ?? 0) + 1;
        }
        setCounts(tally);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="container-app py-8">
      <SectionHeading
        title={t('home.categoriesTitle')}
        subtitle={t('home.categoriesSub')}
        action={
          <Link to="/browse" className="btn-secondary text-sm">
            {t('home.browseAll')} <ArrowRight className="h-4 w-4" />
          </Link>
        }
      />

      {loading ? (
        <LoadingBlock />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((category, index) => {
            const Icon = ICONS[category.icon ?? ''] ?? Gamepad2;
            const count = counts[category.id] ?? counts[category.slug] ?? 0;
            return (
              <Link
                key={category.id}
                to={`/browse?category=${category.slug}`}
                className="card card-hover group flex items-start gap-4 p-5 animate-fade-up"
                style={{ animationDelay: `${index * 50}ms` }}
              >
                <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-gold-500/30 bg-gold-500/10 text-gold-400 transition group-hover:bg-gold-500 group-hover:text-ink-950">
                  <Icon className="h-6 w-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-semibold text-white group-hover:text-gold-300">
                      {category.name}
                    </h2>
                    <ArrowRight className="h-4 w-4 shrink-0 text-ink-500 transition group-hover:translate-x-0.5 group-hover:text-gold-400" />
                  </div>
                  {category.description && (
                    <p className="mt-1 line-clamp-2 text-sm text-ink-400">{category.description}</p>
                  )}
                  <p className="mt-2 text-xs font-semibold text-volt-400">
                    {count} {count === 1 ? 'listing' : 'listings'}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
