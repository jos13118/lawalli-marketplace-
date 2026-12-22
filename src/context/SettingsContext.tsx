import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { FALLBACK_CURRENCIES, formatMoney } from '../lib/currencies';
import { COUNTRIES } from '../lib/countries';
import { FALLBACK_PROVIDERS, availableProviders } from '../lib/payments';
import type { CurrencyDef, HomeContent, PaymentProviderDef, PlatformSettings } from '../types';

interface SettingsValue {
  ready: boolean;
  platform: PlatformSettings;
  home: HomeContent;
  currencies: CurrencyDef[];
  providers: PaymentProviderDef[];
  commissionRate: number;
  currency: CurrencyDef;
  setCurrency: (code: string) => void;
  country: string | null;
  setCountry: (code: string | null) => void;
  money: (amountUsd: number) => string;
}

const DEFAULT_PLATFORM: PlatformSettings = {
  name: 'SALONE GAMING MARKETPLACE',
  tagline: 'BUY • SELL • TRADE • WORLDWIDE.',
  country: 'SL',
  support_email: 'lawallimichael@gmail.com',
  support_phone: '+232 79878610',
  whatsapp: '+232 79878610',
};

const DEFAULT_HOME: HomeContent = {
  hero_title: 'The world marketplace for gaming accounts',
  hero_subtitle:
    'Buy, sell and trade verified gaming accounts, coins and items — secured escrow, worldwide payments, thousands of vetted sellers.',
  hero_cta_buy: 'Browse accounts',
  hero_cta_sell: 'Start selling',
  stats: [
    { label: 'Countries served', value: '190+' },
    { label: 'Gaming categories', value: '8' },
    { label: 'Platform commission', value: '10%' },
    { label: 'Escrow protection', value: '100%' },
  ],
};

const SettingsContext = createContext<SettingsValue | null>(null);

const CURRENCY_KEY = 'lawalli.currency';
const COUNTRY_KEY = 'lawalli.country';

/** Sierra Leone first: it is the only country with a live gateway (Monime) and
 *  the marketplace's home market, so a fresh visitor lands on a checkout that
 *  can actually take their money. */
const DEFAULT_COUNTRY = 'SL';
const DEFAULT_CURRENCY = 'SLE';

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [platform, setPlatform] = useState<PlatformSettings>(DEFAULT_PLATFORM);
  const [home, setHome] = useState<HomeContent>(DEFAULT_HOME);
  const [currencies, setCurrencies] = useState<CurrencyDef[]>(FALLBACK_CURRENCIES);
  const [providers, setProviders] = useState<PaymentProviderDef[]>([]);
  const [commissionRate, setCommissionRate] = useState(10);
  const [country, setCountryState] = useState<string | null>(
    readStored(COUNTRY_KEY) ?? DEFAULT_COUNTRY,
  );
  const [currencyCode, setCurrencyCode] = useState<string>(
    readStored(CURRENCY_KEY) ?? import.meta.env.VITE_DEFAULT_CURRENCY ?? DEFAULT_CURRENCY,
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [platformCfg, homeCfg, currencyCfg, providerCfg, rate] = await Promise.all([
          api.admin.getSetting<PlatformSettings>('platform', DEFAULT_PLATFORM),
          api.admin.getSetting<HomeContent>('home_content', DEFAULT_HOME),
          api.admin.getSetting<CurrencyDef[]>('currencies', FALLBACK_CURRENCIES),
          api.admin.getSetting<PaymentProviderDef[]>('payment_providers', []),
          api.admin.commissionRate(),
        ]);
        if (cancelled) return;
        setPlatform({ ...DEFAULT_PLATFORM, ...platformCfg });
        setHome({ ...DEFAULT_HOME, ...homeCfg });
        if (currencyCfg?.length) setCurrencies(currencyCfg);
        setProviders(providerCfg?.length ? providerCfg : FALLBACK_PROVIDERS);
        setCommissionRate(Number(rate ?? 10));
      } catch {
        // fall back to the bundled defaults — the site still works
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-select a sensible currency for the visitor's country.
  useEffect(() => {
    if (!country) return;
    const stored = readStored(CURRENCY_KEY);
    if (stored) return;
    // Prefer the country's own currency (SL -> SLE). Generic currencies like
    // USD are listed for many countries and would otherwise always win the
    // find() below, leaving Sierra Leonean buyers on a currency their local
    // gateway cannot charge.
    const native = COUNTRIES.find((c) => c.code === country)?.currency;
    const match =
      (native ? currencies.find((c) => c.code === native) : undefined) ??
      currencies.find((c) => c.countries.includes(country));
    if (match && match.code !== currencyCode) setCurrencyCode(match.code);
  }, [country, currencies]); // eslint-disable-line react-hooks/exhaustive-deps

  // Repair an impossible country + currency pairing (e.g. Sierra Leone with AED,
  // which no gateway charges). Without this the checkout dead-ends on
  // "No payment provider is available for your country yet".
  useEffect(() => {
    if (!ready || !providers.length || !country) return;
    if (availableProviders(providers, country, currencyCode).length > 0) return;
    const native = COUNTRIES.find((c) => c.code === country)?.currency;
    const candidates = [
      ...(native ? [native] : []),
      ...currencies.map((c) => c.code),
      'SLE',
      'USD',
    ];
    const usable = candidates.find(
      (code) =>
        code !== currencyCode &&
        currencies.some((c) => c.code === code) &&
        availableProviders(providers, country, code).length > 0,
    );
    if (usable) setCurrencyCode(usable);
  }, [ready, providers, country, currencyCode, currencies]);

  const setCurrency = useCallback((code: string) => {
    setCurrencyCode(code);
    try {
      localStorage.setItem(CURRENCY_KEY, code);
    } catch {
      /* ignore */
    }
  }, []);

  const setCountry = useCallback((code: string | null) => {
    setCountryState(code);
    try {
      if (code) localStorage.setItem(COUNTRY_KEY, code);
      else localStorage.removeItem(COUNTRY_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  const currency = useMemo(
    () => currencies.find((c) => c.code === currencyCode) ?? currencies[0] ?? FALLBACK_CURRENCIES[0],
    [currencies, currencyCode],
  );

  const money = useCallback((amountUsd: number) => formatMoney(amountUsd, currency), [currency]);

  const value = useMemo<SettingsValue>(
    () => ({
      ready,
      platform,
      home,
      currencies,
      providers,
      commissionRate,
      currency,
      setCurrency,
      country,
      setCountry,
      money,
    }),
    [ready, platform, home, currencies, providers, commissionRate, currency, setCurrency, country, setCountry, money],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside <SettingsProvider>');
  return ctx;
}
