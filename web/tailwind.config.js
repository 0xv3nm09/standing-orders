/** @type {import('tailwindcss').Config} */
// Standing Orders — cool paper and ink, one blue accent, and colour otherwise
// spent only on whether something binds. Sits beside Mandate (cream/orange)
// and Séance (night/mint) in the same family without borrowing either palette.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#f4f5f7',
        surface: '#fbfbfc',
        raised: '#ffffff',
        edge: '#dfe2e8',
        ink: '#0d1220',
        muted: '#5d6575',
        faint: '#8b93a3',
        night: '#0a0f1c',
        'night-2': '#111829',
        'night-edge': '#1f2a40',
        accent: '#1557ff',
        'accent-deep': '#0b3fd1',
        bind: { DEFAULT: '#0f8a56', tint: '#e7f6ee', fg: '#0b6b43' },
        replaced: { DEFAULT: '#b45309', tint: '#fdf3e3', fg: '#8f4207' },
        blocked: { DEFAULT: '#d12d2d', tint: '#fdecec', fg: '#a81f1f' },
        draft: { DEFAULT: '#8b93a3', tint: '#f1f3f6', fg: '#4d5565' },
        info: { DEFAULT: '#1557ff', tint: '#eaf0ff', fg: '#0b3fd1' },
      },
      fontFamily: {
        sans: ['"Geist Variable"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Geist Variable"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"Geist Mono Variable"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      borderRadius: { xl2: '14px' },
      boxShadow: {
        card: '0 1px 0 0 rgba(13,18,32,0.03), 0 14px 32px -20px rgba(13,30,70,0.30)',
        raised: '0 1px 0 0 rgba(13,18,32,0.03), 0 6px 16px -10px rgba(13,30,70,0.25)',
        glow: '0 10px 28px -12px rgba(21,87,255,0.55)',
        'glow-bind': '0 10px 26px -14px rgba(15,138,86,0.5)',
      },
      keyframes: {
        fadeUp: { '0%': { opacity: '0', transform: 'translateY(6px)' }, '100%': { opacity: '1', transform: 'none' } },
        pulseSoft: { '0%,100%': { opacity: '1' }, '50%': { opacity: '.5' } },
      },
      animation: { fadeUp: 'fadeUp .35s ease-out both', pulseSoft: 'pulseSoft 2s ease-in-out infinite' },
    },
  },
  plugins: [],
};
