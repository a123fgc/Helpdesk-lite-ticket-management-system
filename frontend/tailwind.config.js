/** @type {import('tailwindcss').Config} */
const withAlpha = (variable) => `rgb(var(${variable}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eff6ff',
          100: '#dbeafe',
          200: '#bfdbfe',
          300: '#93c5fd',
          400: '#60a5fa',
          500: '#3b82f6',
          600: '#2563eb',
          700: '#1d4ed8',
          800: '#1e40af',
          900: '#1e3a8a',
        },
        primary: {
          DEFAULT: withAlpha('--color-primary'),
          hover: withAlpha('--color-primary-hover'),
          soft: withAlpha('--color-primary-soft'),
        },
        canvas: withAlpha('--color-canvas'),
        surface: withAlpha('--color-surface'),
        muted: withAlpha('--color-muted'),
        ink: {
          DEFAULT: withAlpha('--color-ink'),
          soft: withAlpha('--color-ink-soft'),
          muted: withAlpha('--color-ink-muted'),
        },
        line: {
          DEFAULT: withAlpha('--color-line'),
          soft: withAlpha('--color-line-soft'),
        },
        success: {
          DEFAULT: withAlpha('--color-success'),
          soft: withAlpha('--color-success-soft'),
        },
        warning: {
          DEFAULT: withAlpha('--color-warning'),
          soft: withAlpha('--color-warning-soft'),
        },
        danger: {
          DEFAULT: withAlpha('--color-danger'),
          soft: withAlpha('--color-danger-soft'),
        },
        info: {
          DEFAULT: withAlpha('--color-info'),
          soft: withAlpha('--color-info-soft'),
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 1px 2px rgba(15, 23, 42, 0.04), 0 8px 24px rgba(15, 23, 42, 0.04)',
        lift: '0 12px 32px rgba(15, 23, 42, 0.10)',
      },
      borderRadius: {
        control: '0.5rem',
        panel: '0.875rem',
        card: '1rem',
      },
      keyframes: {
        'fade-in': {
          from: { opacity: '0', transform: 'translateY(4px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'scale-in': {
          from: { opacity: '0', transform: 'scale(0.98)' },
          to: { opacity: '1', transform: 'scale(1)' },
        },
        'slide-in': {
          from: { opacity: '0', transform: 'translateX(-8px)' },
          to: { opacity: '1', transform: 'translateX(0)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 160ms ease-out',
        'scale-in': 'scale-in 140ms ease-out',
        'slide-in': 'slide-in 160ms ease-out',
      },
    },
  },
  plugins: [],
};
