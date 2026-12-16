import React from 'react';
import { useI18n } from '../../lib/i18n';

type Tone = 'gold' | 'volt' | 'ok' | 'warn' | 'danger' | 'neutral';

const TONES: Record<Tone, string> = {
  gold: 'border-gold-500/40 bg-gold-500/15 text-gold-300',
  volt: 'border-volt-500/40 bg-volt-500/15 text-volt-300',
  ok: 'border-ok-500/40 bg-ok-500/15 text-ok-400',
  warn: 'border-warn-500/40 bg-warn-500/15 text-warn-400',
  danger: 'border-danger-500/40 bg-danger-500/15 text-danger-400',
  neutral: 'border-ink-600 bg-ink-800 text-ink-300',
};

export function Badge({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: React.ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

const STATUS_TONES: Record<string, Tone> = {
  pending_payment: 'warn',
  payment_processing: 'volt',
  paid: 'ok',
  in_delivery: 'volt',
  delivered: 'volt',
  completed: 'ok',
  cancelled: 'neutral',
  refunded: 'danger',
  disputed: 'danger',
  draft: 'neutral',
  active: 'ok',
  paused: 'warn',
  sold_out: 'neutral',
  pending: 'warn',
  approved: 'ok',
  rejected: 'danger',
  paid_out: 'ok',
  open: 'danger',
  under_review: 'warn',
  awaiting_delivery: 'warn',
  awaiting: 'warn',
};

export function StatusPill({ status, className = '' }: { status: string; className?: string }) {
  const { t } = useI18n();
  const tone = STATUS_TONES[status] ?? 'neutral';
  const label = t(`status.${status}`);
  return (
    <Badge tone={tone} className={className}>
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />
      {label === `status.${status}` ? status.replace(/_/g, ' ') : label}
    </Badge>
  );
}

export default Badge;
