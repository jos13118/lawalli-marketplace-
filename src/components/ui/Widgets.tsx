import React from 'react';
import { Star, ChevronLeft, ChevronRight } from 'lucide-react';

export function Rating({
  value,
  count,
  size = 'sm',
}: {
  value: number;
  count?: number;
  size?: 'sm' | 'md';
}) {
  const rounded = Math.round(value * 2) / 2;
  const starSize = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4.5 w-4.5';
  return (
    <span className="inline-flex items-center gap-1" title={`${value.toFixed(1)} / 5`}>
      <span className="flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((i) => (
          <Star
            key={i}
            className={`${starSize} ${
              i <= rounded ? 'fill-gold-400 text-gold-400' : 'fill-ink-700 text-ink-700'
            }`}
          />
        ))}
      </span>
      <span className={`font-semibold text-ink-300 ${size === 'sm' ? 'text-xs' : 'text-sm'}`}>
        {value.toFixed(1)}
      </span>
      {typeof count === 'number' && (
        <span className="text-xs text-ink-400">({count})</span>
      )}
    </span>
  );
}

export function Avatar({
  name,
  url,
  size = 'md',
  verified = false,
}: {
  name: string;
  url?: string | null;
  size?: 'sm' | 'md' | 'lg';
  verified?: boolean;
}) {
  const dims = { sm: 'h-8 w-8 text-xs', md: 'h-10 w-10 text-sm', lg: 'h-16 w-16 text-xl' }[size];
  const initials = name
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <span className="relative inline-flex shrink-0">
      {url ? (
        <img
          src={url}
          alt={name}
          className={`${dims} rounded-full object-cover ring-1 ring-ink-600`}
          loading="lazy"
        />
      ) : (
        <span
          className={`${dims} flex items-center justify-center rounded-full bg-gradient-to-br from-gold-600/70 to-volt-600/70 font-semibold text-white ring-1 ring-ink-600`}
        >
          {initials || '?'}
        </span>
      )}
      {verified && (
        <span
          className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-ink-900 bg-volt-500"
          title="Verified"
        >
          <svg viewBox="0 0 12 12" className="h-2 w-2 fill-ink-950">
            <path d="M10 3L4.5 8.5 2 6" stroke="currentColor" strokeWidth="2" fill="none" />
          </svg>
        </span>
      )}
    </span>
  );
}

export function Pagination({
  page,
  pageCount,
  onChange,
}: {
  page: number;
  pageCount: number;
  onChange: (page: number) => void;
}) {
  if (pageCount <= 1) return null;
  return (
    <nav className="mt-8 flex items-center justify-center gap-2" aria-label="Pagination">
      <button
        type="button"
        className="btn-secondary h-10 w-10 !px-0"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        aria-label="Previous page"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          aria-current={n === page ? 'page' : undefined}
          className={`h-10 min-w-10 rounded-xl px-3 text-sm font-semibold transition ${
            n === page
              ? 'bg-gold-500 text-ink-950'
              : 'border border-ink-600 bg-ink-850 text-ink-300 hover:border-gold-500/50 hover:text-white'
          }`}
        >
          {n}
        </button>
      ))}
      <button
        type="button"
        className="btn-secondary h-10 w-10 !px-0"
        disabled={page >= pageCount}
        onClick={() => onChange(page + 1)}
        aria-label="Next page"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </nav>
  );
}

export function Tabs({
  tabs,
  active,
  onChange,
  className = '',
}: {
  tabs: Array<{ id: string; label: React.ReactNode; badge?: number }>;
  active: string;
  onChange: (id: string) => void;
  className?: string;
}) {
  return (
    <div className={`flex gap-1 overflow-x-auto scrollbar-none rounded-xl border border-ink-700 bg-ink-900/70 p-1 ${className}`}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => onChange(tab.id)}
          className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
            active === tab.id
              ? 'bg-gold-500 text-ink-950'
              : 'text-ink-300 hover:bg-ink-800 hover:text-white'
          }`}
        >
          {tab.label}
          {typeof tab.badge === 'number' && tab.badge > 0 && (
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                active === tab.id ? 'bg-ink-950/25 text-ink-950' : 'bg-ink-700 text-ink-200'
              }`}
            >
              {tab.badge}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

export function SectionHeading({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-xl font-bold text-white sm:text-2xl">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-ink-400">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  tone = 'neutral',
  icon,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: 'gold' | 'volt' | 'ok' | 'danger' | 'neutral';
  icon?: React.ReactNode;
}) {
  const tones = {
    gold: 'text-gold-300 border-gold-500/30',
    volt: 'text-volt-300 border-volt-500/30',
    ok: 'text-ok-400 border-ok-500/30',
    danger: 'text-danger-400 border-danger-500/30',
    neutral: 'text-white border-ink-700',
  }[tone];
  return (
    <div className={`card p-4 ${tones}`}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">{label}</p>
        {icon && <span className="text-ink-500">{icon}</span>}
      </div>
      <p className="mt-2 font-display text-2xl font-bold text-white">{value}</p>
      {hint && <p className="mt-1 text-xs text-ink-400">{hint}</p>}
    </div>
  );
}
