/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#FAF7F2",
        ink: "#1C1917",
        terracotta: "#B4533C",
        stone: {
          100: "#F1ECE5",
          200: "#E5DED5",
          300: "#D2C9BE",
          500: "#81786E",
          700: "#514A43",
        },
      },
      fontFamily: {
        serif: ["Fraunces", "Georgia", "serif"],
        sans: ["Inter", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
