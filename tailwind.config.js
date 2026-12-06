/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
      colors: { ink: '#0a0a0a', line: '#e5e5e5', mute: '#6b6b6b', soft: '#f5f5f5' },
      boxShadow: { card: '0 1px 2px rgba(0,0,0,0.04)', pop: '0 12px 40px rgba(0,0,0,0.12)' },
    },
  },
  plugins: [],
};
