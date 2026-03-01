/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#111111',
        panel: '#171717',
        panelSoft: '#212121',
        line: '#2A2A2A',
        ink: '#ECECEC',
        muted: '#A3A3A3',
        cyanGlow: '#10A37F',
        mint: '#34D399',
      },
      fontFamily: {
        display: ['Space Grotesk', 'sans-serif'],
        body: ['IBM Plex Sans', 'sans-serif'],
      },
      boxShadow: {
        halo: '0 0 0 1px rgba(16,163,127,0.22), 0 16px 40px -26px rgba(0,0,0,0.9)',
      },
      keyframes: {
        rise: {
          '0%': { opacity: 0, transform: 'translateY(18px)' },
          '100%': { opacity: 1, transform: 'translateY(0)' },
        },
        pulseDot: {
          '0%, 80%, 100%': { opacity: 0.2, transform: 'translateY(0)' },
          '40%': { opacity: 1, transform: 'translateY(-4px)' },
        },
      },
      animation: {
        rise: 'rise 500ms ease-out both',
        pulseDot: 'pulseDot 1.2s infinite ease-in-out',
      },
    },
  },
  plugins: [],
}
