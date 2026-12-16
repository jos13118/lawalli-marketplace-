import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Home, LayoutGrid, ShoppingCart, MessageCircle, User } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../lib/i18n';

/** Bottom tab bar shown on phones — the native-app feel on mobile web. */
export function MobileNav() {
  const { count } = useCart();
  const { user } = useAuth();
  const { t } = useI18n();
  const { pathname } = useLocation();

  const hidden = pathname.startsWith('/admin') || pathname.startsWith('/seller');
  if (hidden) return null;

  const items = [
    { to: '/', icon: Home, label: t('nav.home'), end: true },
    { to: '/browse', icon: LayoutGrid, label: t('nav.browse'), end: false },
    { to: '/cart', icon: ShoppingCart, label: t('nav.cart'), end: false, badge: count },
    { to: '/messages', icon: MessageCircle, label: t('nav.messages'), end: false },
    { to: user ? '/account' : '/login', icon: User, label: t('nav.account'), end: false },
  ];

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-ink-700 bg-ink-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      aria-label="Mobile navigation"
    >
      <ul className="mx-auto flex max-w-lg">
        {items.map(({ to, icon: Icon, label, end, badge }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                `relative flex flex-col items-center gap-0.5 py-2.5 text-[10px] font-medium transition ${
                  isActive ? 'text-gold-400' : 'text-ink-400 hover:text-white'
                }`
              }
            >
              <span className="relative">
                <Icon className="h-5 w-5" />
                {typeof badge === 'number' && badge > 0 && (
                  <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-gold-500 px-1 text-[9px] font-bold text-ink-950">
                    {badge > 9 ? '9+' : badge}
                  </span>
                )}
              </span>
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default MobileNav;
