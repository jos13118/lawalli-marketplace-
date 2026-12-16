/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Deep space base — the Lawalli "arena" darks
        ink: {
          950: '#04060C',
          900: '#080B14',
          850: '#0B1020',
          800: '#101728',
          700: '#182036',
          600: '#232D48',
          500: '#33405F',
          400: '#5A6785',
          300: '#8892AC',
          200: '#B7BFD2',
          100: '#DDE3EE',
        },
        // Lawalli gold — the brand
        gold: {
          50: '#FFF9E8',
          100: '#FFF0C4',
          200: '#FFE18A',
          300: '#FFCF52',
          400: '#FBBF24',
          500: '#F2A900',
          600: '#D18B00',
          700: '#A56A00',
          800: '#7A4E00',
          900: '#4A2F00',
        },
        // Electric cyan — actions, links, "live" states
        volt: {
          300: '#67E8F9',
          400: '#22D3EE',
          500: '#06B6D4',
          600: '#0891B2',
        },
        // Semantic
        ok: { 400: '#4ADE80', 500: '#22C55E', 600: '#16A34A' },
        warn: { 400: '#FBBF24', 500: '#F59E0B' },
        danger: { 400: '#F87171', 500: '#EF4444', 600: '#DC2626' },
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 0 0 rgba(255,255,255,0.04) inset, 0 12px 32px -16px rgba(0,0,0,0.9)',
        glow: '0 0 0 1px rgba(242,169,0,0.25), 0 8px 40px -12px rgba(242,169,0,0.35)',
        volt: '0 8px 40px -12px rgba(34,211,238,0.45)',
      },
      backgroundImage: {
        'grid-fade':
          'radial-gradient(ellipse at top, rgba(34,211,238,0.08), transparent 55%), radial-gradient(ellipse at bottom right, rgba(242,169,0,0.08), transparent 50%)',
        'brand-gradient': 'linear-gradient(135deg, #F2A900 0%, #FFCF52 50%, #22D3EE 100%)',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'pulse-dot': {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%': { opacity: '0.5', transform: 'scale(0.85)' },
        },
        marquee: {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(-50%)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.5s ease-out both',
        'pulse-dot': 'pulse-dot 1.6s ease-in-out infinite',
        marquee: 'marquee 28s linear infinite',
      },
    },
  },
  plugins: [],
};
