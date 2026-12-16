import React, { useEffect, useState } from 'react';
import { Gauge } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import { Badge } from '../ui/Badge';
import {
  RATING_MAX,
  RATING_MIN,
  RATING_VALUES,
  clampRating,
  tierFor,
} from './constants';

interface Props {
  value: number | null;
  onChange: (rating: number) => void;
  /** hides the explanatory hint when there is no room (e.g. inside a modal) */
  compact?: boolean;
}

/**
 * eFootball rating selection table — 2250 → 3400.
 * A clickable grid for quick picks plus an exact numeric field for the
 * seller's precise rating. The chosen value is echoed back as a badge so it
 * is obvious what will be stored.
 */
export function RatingTable({ value, onChange, compact = false }: Props) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(value == null ? '' : String(value));

  useEffect(() => {
    setDraft(value == null ? '' : String(value));
  }, [value]);

  const commitDraft = () => {
    const n = Number.parseInt(draft, 10);
    if (Number.isNaN(n)) {
      setDraft(value == null ? '' : String(value));
      return;
    }
    const next = clampRating(n);
    setDraft(String(next));
    if (next !== value) onChange(next);
  };

  const tier = tierFor(value);

  return (
    <div className="rounded-xl border border-ink-700 bg-ink-900/60">
      {/* header ------------------------------------------------------- */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-700/80 px-3 py-3 sm:px-4">
        <div className="flex items-center gap-2">
          <Gauge className="h-4 w-4 text-gold-400" />
          <div>
            <p className="text-sm font-semibold text-white">{t('efb.ratingTitle')}</p>
            {!compact && (
              <p className="text-xs text-ink-400">{t('efb.ratingHint')}</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-ink-400">{t('efb.ratingSelected')}</span>
          {value == null ? (
            <span className="rounded-lg border border-dashed border-ink-600 px-3 py-1.5 text-sm font-semibold text-ink-500">
              —
            </span>
          ) : (
            <span className="inline-flex items-center gap-2 rounded-lg border border-gold-500/50 bg-gold-500/10 px-3 py-1.5">
              <span className="font-display text-lg font-bold tabular-nums text-gold-300">{value}</span>
              <Badge tone={tier.chip as 'neutral'}>{tier.label}</Badge>
            </span>
          )}
        </div>
      </div>

      {/* exact entry -------------------------------------------------- */}
      <div className="flex flex-wrap items-end gap-3 border-b border-ink-700/60 px-3 py-3 sm:px-4">
        <label className="w-40">
          <span className="label mb-1 block text-xs">{t('efb.ratingExact')}</span>
          <input
            type="number"
            inputMode="numeric"
            min={RATING_MIN}
            max={RATING_MAX}
            step={1}
            value={draft}
            placeholder={`${RATING_MIN} – ${RATING_MAX}`}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitDraft}
            onKeyDown={(e) => e.key === 'Enter' && commitDraft()}
            className="input py-2 tabular-nums"
          />
        </label>
        <p className="pb-2.5 text-xs text-ink-500">
          {t('efb.ratingRange', { min: RATING_MIN, max: RATING_MAX })}
        </p>
      </div>

      {/* selection table ---------------------------------------------- */}
      <div className="max-h-64 overflow-y-auto px-3 py-3 sm:max-h-80 sm:px-4">
        <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8 md:grid-cols-10">
          {RATING_VALUES.map((r) => {
            const active = r === value;
            const tierCls = tierFor(r).className;
            return (
              <button
                key={r}
                type="button"
                aria-pressed={active}
                aria-label={`${t('efb.ratingAria')} ${r}`}
                onClick={() => onChange(r)}
                className={`h-9 rounded-lg border text-xs font-semibold tabular-nums transition focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 ${
                  active
                    ? 'border-gold-500 bg-gold-500 text-ink-950 shadow-[0_0_0_3px_rgba(242,169,0,0.25)]'
                    : `${tierCls} hover:border-gold-500/60 hover:text-white`
                }`}
              >
                {r}
              </button>
            );
          })}
        </div>
      </div>

      {/* tier legend --------------------------------------------------- */}
      <div className="flex flex-wrap gap-2 border-t border-ink-700/60 px-3 py-2.5 sm:px-4">
        <span className="text-xs text-ink-500">{t('efb.tiers')}:</span>
        {['Rising', 'Contender', 'Elite', 'Legend'].map((label, i) => (
          <span key={label} className="text-xs font-medium">
            <span
              className={`mr-1 inline-block h-2 w-2 rounded-full ${
                ['bg-ink-500', 'bg-volt-500', 'bg-gold-500', 'bg-danger-500'][i]
              }`}
            />
            <span className="text-ink-400">{label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
