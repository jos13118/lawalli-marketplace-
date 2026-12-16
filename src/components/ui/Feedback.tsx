import React from 'react';
import { Loader2, Inbox } from 'lucide-react';
import { useI18n } from '../../lib/i18n';

export function Spinner({ className = 'h-5 w-5' }: { className?: string }) {
  return <Loader2 className={`animate-spin text-gold-500 ${className}`} aria-hidden="true" />;
}

export function LoadingBlock({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-ink-400">
      <Spinner className="h-8 w-8" />
      <p className="text-sm">{label ?? t('common.loading')}</p>
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />;
}

export function ProductSkeleton() {
  return (
    <div className="card overflow-hidden">
      <Skeleton className="aspect-[4/3] w-full rounded-none" />
      <div className="space-y-2 p-4">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-6 w-1/3" />
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  subtitle,
  action,
  icon,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-ink-600 bg-ink-900/50 px-6 py-14 text-center">
      <span className="rounded-2xl border border-ink-700 bg-ink-800 p-3 text-ink-300">
        {icon ?? <Inbox className="h-6 w-6" />}
      </span>
      <div>
        <p className="font-display text-base font-semibold text-white">{title}</p>
        {subtitle && <p className="mx-auto mt-1 max-w-sm text-sm text-ink-400">{subtitle ?? t('common.tryAgain')}</p>}
      </div>
      {action}
    </div>
  );
}

export default Spinner;
