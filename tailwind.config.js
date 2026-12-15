/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        coral: "#FF6B6B",
        cream: "#FFF8F0",
        plum: "#3D2C3E",
        mint: "#7ED9C4"
      },
      fontFamily: {
        sans: ["DM Sans", "sans-serif"],
        display: ["Nunito", "sans-serif"]
      }
    }
  },
  plugins: []
};
