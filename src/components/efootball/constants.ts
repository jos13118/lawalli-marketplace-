/**
 * eFootball-only constants.
 *
 * Everything in this file describes the eFootball game: its matchmaking
 * rating band (2250 – 3400) and its 10-division ladder. Nothing from any
 * other title may be added here.
 */

/** Lowest selectable eFootball rating. */
export const RATING_MIN = 2250;
/** Highest selectable eFootball rating. */
export const RATING_MAX = 3400;
/** Grid granularity — the exact value can still be typed in. */
export const RATING_STEP = 10;

/** Every selectable rating: 2250, 2260 … 3400. */
export const RATING_VALUES: number[] = (() => {
  const out: number[] = [];
  for (let v = RATING_MIN; v <= RATING_MAX; v += RATING_STEP) out.push(v);
  return out;
})();

/** eFootball ladder, ordered the way sellers read it: Division 10 → Division 1. */
export const DIVISIONS = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1] as const;

export type MatchMode = 'pvp' | 'ai';

export function divisionLabel(n: number): string {
  return `Division ${n}`;
}

interface Tier {
  key: string;
  label: string;
  className: string;
  chip: string;
}

/** Cosmetic bands used to colour-code the rating grid. */
const TIERS: Array<{ until: number; tier: Tier }> = [
  { until: 2499, tier: { key: 'rising', label: 'Rising', className: 'border-ink-600 bg-ink-800 text-ink-300', chip: 'neutral' } },
  { until: 2799, tier: { key: 'contender', label: 'Contender', className: 'border-volt-500/40 bg-volt-500/10 text-volt-300', chip: 'volt' } },
  { until: 3099, tier: { key: 'elite', label: 'Elite', className: 'border-gold-500/40 bg-gold-500/10 text-gold-300', chip: 'gold' } },
  { until: RATING_MAX, tier: { key: 'legend', label: 'Legend', className: 'border-danger-500/40 bg-danger-500/10 text-danger-400', chip: 'danger' } },
];

export function tierFor(rating: number | null | undefined): Tier {
  const r = rating ?? RATING_MIN;
  return (TIERS.find((t) => r <= t.until) ?? TIERS[TIERS.length - 1]).tier;
}

/** Clamp an arbitrary number into the valid eFootball rating band. */
export function clampRating(value: number): number {
  if (!Number.isFinite(value)) return RATING_MIN;
  return Math.min(RATING_MAX, Math.max(RATING_MIN, Math.round(value)));
}
