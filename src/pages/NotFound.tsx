import React from 'react';
import { Link } from 'react-router-dom';
import { Compass, Search } from 'lucide-react';
import { useI18n } from '../lib/i18n';

export default function NotFound() {
  const { t } = useI18n();
  return (
    <div className="container-app flex flex-col items-center justify-center py-20 text-center">
      <p className="font-display text-7xl font-bold text-gradient">404</p>
      <h1 className="mt-4 text-2xl font-bold text-white">Page not found</h1>
      <p className="mt-2 max-w-md text-sm text-ink-400">
        The page you are looking for does not exist, was moved, or the link is broken.
      </p>
      <div className="mt-7 flex flex-col gap-3 sm:flex-row">
        <Link to="/" className="btn-primary px-5 py-3">
          <Compass className="h-4 w-4" /> {t('nav.home')}
        </Link>
        <Link to="/browse" className="btn-secondary px-5 py-3">
          <Search className="h-4 w-4" /> {t('home.browseAll')}
        </Link>
      </div>
    </div>
  );
}
