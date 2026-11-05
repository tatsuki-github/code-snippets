/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      animation: {
        'spin-slow': 'spin 1.5s linear infinite',
      },
      borderWidth: {
        '3': '3px',
        '4': '4px',
        '5': '5px',
        '6': '6px',
        '8': '8px',
      },
      colors: {
        'light-green': '#8effa9',
        'medium-green': '#4cda87',
        'dark-teal': '#008066',
      }
    },
  },
  variants: {
    extend: {
      textColor: ['focus-within'], // ここを追加
    },
  },
  plugins: [],
}
