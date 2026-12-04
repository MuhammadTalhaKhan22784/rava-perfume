/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ground: '#09080A', panel: '#141215', ivory: '#F2ECE4', smoke: '#A69F98', ember: '#D4A35A', emberDeep: '#9A6A2A',
      },
      fontFamily: { serif: ['"Bodoni Moda"', 'Georgia', 'serif'], sans: ['Montserrat', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [],
}
