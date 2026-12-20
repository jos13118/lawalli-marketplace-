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
        <linearGradient id="salone-mark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6EE7A0" />
          <stop offset="0.55" stopColor="#22C55E" />
          <stop offset="1" stopColor="#16A34A" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill="#080B14" />
      <text
        x="32"
        y="43"
        textAnchor="middle"
        fontFamily="'Space Grotesk', Arial, sans-serif"
        fontSize="28"
        fontWeight="700"
        letterSpacing="-1"
        fill="url(#salone-mark)"
      >
        SM
      </text>
      <circle cx="53" cy="13" r="3.5" fill="#6EE7A0" />
    </svg>
  );
}

export function Logo({ size = 'md', showText = true, className = '' }: LogoProps) {
  return (
    <Link
      to="/"
      className={`group flex items-center gap-2.5 ${className}`}
      aria-label="SALONE GAMING MARKETPLACE — home"
    >
      <LogoMark className={`${MARK_SIZES[size]} shrink-0 ring-1 ring-ok-500/40 transition group-hover:ring-ok-500/80`} />
      {showText && (
        <span className="flex flex-col leading-none">
          <span className="font-display text-base font-bold tracking-wide text-white sm:text-lg">
            SALONE GAMING
          </span>
          <span className="text-[9px] font-semibold tracking-[0.22em] text-ok-400 sm:text-[10px]">
            MARKETPLACE
          </span>
        </span>
      )}
    </Link>
  );
}

export default Logo;
