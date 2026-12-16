import React, { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  Search,
  ShoppingCart,
  Menu,
  X,
  User,
  LayoutDashboard,
  Package,
  Heart,
  LogOut,
  ChevronDown,
  Globe,
  Banknote,
  ShieldCheck,
} from 'lucide-react';
import { Logo } from '../ui/Logo';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useSettings } from '../../context/SettingsContext';
import { useI18n, LOCALES, LocaleCode } from '../../lib/i18n';
import { api } from '../../lib/api';
import { countryFlag } from '../../lib/countries';

const NAV = [
  { to: '/', labelKey: 'nav.home', end: true },
  { to: '/browse', labelKey: 'nav.browse', end: false },
  { to: '/categories', labelKey: 'nav.categories', end: false },
  { to: '/sell', labelKey: 'nav.sell', end: false },
  { to: '/help', labelKey: 'nav.help', end: false },
];

export function Header() {
  const { t, locale, setLocale } = useI18n();
  const { user, profile, isAdmin, canSell, signOut } = useAuth();
  const { count } = useCart();
  const { currencies, currency, setCurrency, country, platform } = useSettings();
  const navigate = useNavigate();
  const location = useLocation();

  const [query, setQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
    setAccountOpen(false);
  }, [location.pathname]);

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/browse?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <header className="sticky top-0 z-50">
      {/* announcement strip */}
      <div className="bg-gradient-to-r from-gold-600 via-gold-500 to-gold-600 text-ink-950">
        <div className="container-app flex h-8 items-center justify-center overflow-hidden">
          <p className="truncate text-[11px] font-bold tracking-[0.18em] sm:text-xs">
            {platform.tagline}
          </p>
        </div>
      </div>

      <div className="border-b border-ink-700/80 bg-ink-950/85 backdrop-blur-lg">
        <div className="container-app flex h-16 items-center gap-3 sm:gap-4">
          <Logo size="md" className="shrink-0" />

          {/* search */}
          <form onSubmit={submitSearch} className="hidden flex-1 md:block" role="search">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('common.search_ph')}
                aria-label={t('common.search')}
                className="input pl-9 pr-3"
              />
            </div>
          </form>

          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            {/* currency */}
            <label className="relative hidden sm:block">
              <span className="sr-only">{t('common.currency')}</span>
              <Banknote className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
              <select
                value={currency.code}
                onChange={(e) => setCurrency(e.target.value)}
                className="input cursor-pointer appearance-none py-2 pl-8 pr-7 text-xs font-semibold"
              >
                {currencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </select>
            </label>

            {/* language */}
            <div className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => setLangOpen((v) => !v)}
                className="btn-ghost px-2.5 py-2 text-xs font-semibold"
                aria-expanded={langOpen}
              >
                <Globe className="h-4 w-4" />
                {LOCALES.find((l) => l.code === locale)?.flag}
                <ChevronDown className="h-3 w-3" />
              </button>
              {langOpen && (
                <div className="absolute right-0 top-full mt-2 w-40 overflow-hidden rounded-xl border border-ink-600 bg-ink-850 py-1 shadow-card">
                  {LOCALES.map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => {
                        setLocale(l.code as LocaleCode);
                        setLangOpen(false);
                      }}
                      className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition hover:bg-ink-800 ${
                        locale === l.code ? 'text-gold-400' : 'text-ink-200'
                      }`}
                    >
                      <span>{l.flag}</span> {l.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* cart */}
            <Link to="/cart" className="btn-ghost relative px-2.5 py-2" aria-label={t('nav.cart')}>
              <ShoppingCart className="h-5 w-5" />
              {count > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-gold-500 px-1 text-[10px] font-bold text-ink-950">
                  {count > 99 ? '99+' : count}
                </span>
              )}
            </Link>

            {/* account */}
            {user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAccountOpen((v) => !v)}
                  className="btn-ghost gap-2 px-2.5 py-2"
                  aria-expanded={accountOpen}
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-gold-600 to-volt-600 text-xs font-bold text-white">
                    {(profile?.display_name || profile?.username || user.email || '?').slice(0, 1).toUpperCase()}
                  </span>
                  <span className="hidden max-w-24 truncate text-sm font-medium lg:block">
                    {profile?.display_name || profile?.username}
                  </span>
                  <ChevronDown className="h-3 w-3" />
                </button>
                {accountOpen && (
                  <div className="absolute right-0 top-full mt-2 w-60 overflow-hidden rounded-xl border border-ink-600 bg-ink-850 py-1 shadow-card">
                    <div className="border-b border-ink-700 px-3 py-2">
                      <p className="truncate text-sm font-semibold text-white">{profile?.display_name}</p>
                      <p className="truncate text-xs text-ink-400">{user.email}</p>
                    </div>
                    <MenuLink to="/account" icon={<User className="h-4 w-4" />} label={t('nav.account')} />
                    <MenuLink to="/orders" icon={<Package className="h-4 w-4" />} label={t('nav.orders')} />
                    <MenuLink to="/messages" icon={<Heart className="h-4 w-4" />} label={t('nav.messages')} />
                    {(canSell || isAdmin) && (
                      <MenuLink
                        to="/seller"
                        icon={<LayoutDashboard className="h-4 w-4" />}
                        label={t('nav.seller')}
                      />
                    )}
                    {isAdmin && (
                      <MenuLink to="/admin" icon={<ShieldCheck className="h-4 w-4" />} label={t('nav.admin')} />
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        void signOut().then(() => navigate('/'));
                      }}
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-danger-400 transition hover:bg-ink-800"
                    >
                      <LogOut className="h-4 w-4" /> {t('auth.logout')}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="hidden items-center gap-2 sm:flex">
                <Link to="/login" className="btn-ghost text-sm">
                  {t('nav.login')}
                </Link>
                <Link to="/register" className="btn-primary px-3.5 py-2 text-sm">
                  {t('nav.register')}
                </Link>
              </div>
            )}

            {/* mobile menu toggle */}
            <button
              type="button"
              className="btn-ghost px-2.5 py-2 md:hidden"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Menu"
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* category bar */}
        <div className="container-app hidden items-center gap-1 pb-2 md:flex">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  isActive ? 'bg-ink-800 text-gold-400' : 'text-ink-300 hover:bg-ink-850 hover:text-white'
                }`
              }
            >
              {t(item.labelKey)}
            </NavLink>
          ))}
          <span className="ml-auto text-xs text-ink-500">
            {countryFlag(country)} {country ?? 'Worldwide'} · {currency.code}
          </span>
        </div>
      </div>

      {/* mobile drawer */}
      {menuOpen && (
        <div className="border-b border-ink-700 bg-ink-900/98 backdrop-blur-lg md:hidden">
          <div className="container-app space-y-3 py-4">
            <form onSubmit={submitSearch} role="search">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('common.search_ph')}
                  className="input pl-9"
                />
              </div>
            </form>

            <nav className="grid gap-1">
              {NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-ink-200 transition hover:bg-ink-800 hover:text-white"
                >
                  {t(item.labelKey)}
                </NavLink>
              ))}
              {user && (
                <>
                  <NavLink to="/account" className="rounded-lg px-3 py-2.5 text-sm font-medium text-ink-200 hover:bg-ink-800">
                    {t('nav.account')}
                  </NavLink>
                  <NavLink to="/orders" className="rounded-lg px-3 py-2.5 text-sm font-medium text-ink-200 hover:bg-ink-800">
                    {t('nav.orders')}
                  </NavLink>
                  <NavLink to="/messages" className="rounded-lg px-3 py-2.5 text-sm font-medium text-ink-200 hover:bg-ink-800">
                    {t('nav.messages')}
                  </NavLink>
                </>
              )}
            </nav>

            <div className="flex gap-2">
              <select
                value={currency.code}
                onChange={(e) => setCurrency(e.target.value)}
                className="input flex-1 text-xs font-semibold sm:hidden"
                aria-label={t('common.currency')}
              >
                {currencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
              <select
                value={locale}
                onChange={(e) => setLocale(e.target.value as LocaleCode)}
                className="input flex-1 text-xs font-semibold sm:hidden"
                aria-label={t('common.language')}
              >
                {LOCALES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.flag} {l.name}
                  </option>
                ))}
              </select>
            </div>

            {!user && (
              <div className="flex gap-2">
                <Link to="/login" className="btn-secondary flex-1">
                  {t('nav.login')}
                </Link>
                <Link to="/register" className="btn-primary flex-1">
                  {t('nav.register')}
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

function MenuLink({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
  return (
    <Link
      to={to}
      className="flex items-center gap-2.5 px-3 py-2 text-sm text-ink-200 transition hover:bg-ink-800 hover:text-white"
    >
      {icon} {label}
    </Link>
  );
}

export default Header;
