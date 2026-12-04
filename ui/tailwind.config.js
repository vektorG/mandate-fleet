/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#080a0d",
        panel: "#0f1217",
        raised: "#141920",
        line: "#242b36",
        muted: "#8790a3",
        accent: "#8ef0b5",
        danger: "#ff6464",
        warn: "#f0c96a",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["IBM Plex Mono", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};
