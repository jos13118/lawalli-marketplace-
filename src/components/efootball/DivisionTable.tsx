import React from 'react';
import { Swords, Bot, Check } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import { DIVISIONS, divisionLabel, type MatchMode } from './constants';

interface Props {
  pvp: number | null;
  ai: number | null;
  onChange: (mode: MatchMode, value: number | null) => void;
}

const HEAD = 'border-b border-ink-700 px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-ink-400';

/**
 * eFootball division selection table — Division 10 → Division 1 with the two
 * official match categories (PvP and AI). Tap a cell to place the account in
 * that division for that category; tap it again to clear it.
 */
export function DivisionTable({ pvp, ai, onChange }: Props) {
  const { t } = useI18n();

  const cell = (mode: MatchMode, n: number) => {
    const active = (mode === 'pvp' ? pvp : ai) === n;
    return (
      <td className="border-b border-ink-700/60 px-2 py-1.5">
        <button
          type="button"
          aria-pressed={active}
          aria-label={`${divisionLabel(n)} — ${mode === 'pvp' ? t('efb.pvp') : t('efb.ai')}`}
          onClick={() => onChange(mode, active ? null : n)}
          className={`flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 ${
            active
              ? mode === 'pvp'
                ? 'border-volt-500 bg-volt-500 text-ink-950'
                : 'border-gold-500 bg-gold-500 text-ink-950'
              : 'border-ink-700 bg-ink-900 text-ink-300 hover:border-gold-500/60 hover:text-white'
          }`}
        >
          {active && <Check className="h-3.5 w-3.5" />}
          {n}
        </button>
      </td>
    );
  };

  return (
    <div className="overflow-hidden rounded-xl border border-ink-700 bg-ink-900/60">
      {/* summary -------------------------------------------------------- */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-700/80 px-3 py-3 sm:px-4">
        <div>
          <p className="text-sm font-semibold text-white">{t('efb.divisionTitle')}</p>
          <p className="text-xs text-ink-400">{t('efb.divisionHint')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-volt-500/40 bg-volt-500/10 px-2.5 py-1.5 text-xs font-semibold text-volt-300">
            <Swords className="h-3.5 w-3.5" />
            {t('efb.pvpShort')}: {pvp == null ? t('efb.notPlaced') : divisionLabel(pvp)}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-gold-500/40 bg-gold-500/10 px-2.5 py-1.5 text-xs font-semibold text-gold-300">
            <Bot className="h-3.5 w-3.5" />
            {t('efb.aiShort')}: {ai == null ? t('efb.notPlaced') : divisionLabel(ai)}
          </span>
        </div>
      </div>

      {/* table ---------------------------------------------------------- */}
      <div className="overflow-x-auto px-2 py-2 sm:px-3">
        <table className="w-full min-w-[320px] border-collapse">
          <thead>
            <tr>
              <th className={`${HEAD} w-1/2`}>{t('efb.divisionCol')}</th>
              <th className={`${HEAD} w-1/4`}>
                <span className="inline-flex items-center gap-1.5">
                  <Swords className="h-3.5 w-3.5 text-volt-400" />
                  {t('efb.pvpShort')}
                </span>
              </th>
              <th className={`${HEAD} w-1/4`}>
                <span className="inline-flex items-center gap-1.5">
                  <Bot className="h-3.5 w-3.5 text-gold-400" />
                  {t('efb.aiShort')}
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            {DIVISIONS.map((n) => (
              <tr key={n} className="transition hover:bg-ink-800/40">
                <td className="border-b border-ink-700/60 px-3 py-1.5">
                  <span className="flex items-center gap-2">
                    <span
                      className={`inline-flex h-6 min-w-6 items-center justify-center rounded-md px-1.5 text-[11px] font-bold tabular-nums ${
                        n === 1
                          ? 'bg-gold-500 text-ink-950'
                          : n <= 3
                            ? 'bg-volt-500/20 text-volt-300'
                            : 'bg-ink-800 text-ink-400'
                      }`}
                    >
                      {n}
                    </span>
                    <span className="text-sm font-semibold text-ink-100">{divisionLabel(n)}</span>
                  </span>
                </td>
                {cell('pvp', n)}
                {cell('ai', n)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="border-t border-ink-700/60 px-3 py-2.5 text-xs text-ink-500 sm:px-4">
        {t('efb.divisionFootnote')}
      </p>
    </div>
  );
}
