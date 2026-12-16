import React from 'react';
import { Link } from 'react-router-dom';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  className?: string;
}

const MARK_SIZES = { sm: 'h-8 w-8 rounded-lg', md: 'h-10 w-10 rounded-xl', lg: 'h-14 w-14 rounded-2xl' };

export function LogoMark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="lawalli-mark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFCF52" />
          <stop offset="0.55" stopColor="#F2A900" />
          <stop offset="1" stopColor="#22D3EE" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill="#080B14" />
      <path
        d="M16 14h16.5c8.6 0 14.6 5.2 14.6 13.1 0 6.1-3.6 10.4-9.3 12l10.6 12.9H37.4L27.6 40.6h-4.9v11.4H16V14zm6.7 6.1v10.6h8.9c4.6 0 7.4-2.1 7.4-5.4 0-3.3-2.8-5.2-7.4-5.2h-8.9z"
        fill="url(#lawalli-mark)"
      />
      <circle cx="49" cy="17" r="4.5" fill="#22D3EE" />
    </svg>
  );
}

export function Logo({ size = 'md', showText = true, className = '' }: LogoProps) {
  return (
    <Link
      to="/"
      className={`group flex items-center gap-2.5 ${className}`}
      aria-label="LAWALLI GAMING ACCOUNT SALES — home"
    >
      <LogoMark className={`${MARK_SIZES[size]} shrink-0 ring-1 ring-gold-500/30 transition group-hover:ring-gold-500/70`} />
      {showText && (
        <span className="flex flex-col leading-none">
          <span className="font-display text-base font-bold tracking-wide text-white sm:text-lg">
            LAWALLI
          </span>
          <span className="text-[9px] font-semibold tracking-[0.22em] text-gold-500 sm:text-[10px]">
            GAMING ACCOUNT SALES
          </span>
        </span>
      )}
    </Link>
  );
}

export default Logo;
