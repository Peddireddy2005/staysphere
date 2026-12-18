/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class", // no stray `dark:` utilities fire from the OS theme
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        heading: ["Manrope", "sans-serif"],
        body: ["Manrope", "sans-serif"],
        data: ["\"IBM Plex Mono\"", "ui-monospace", "monospace"],
      },
      colors: {
        brand: {
          50: "#f1ebfa",
          100: "#e6deef",
          200: "#d8c8f1",
          300: "#b59adc",
          400: "#9472cb",
          500: "#7650bb",
          600: "#6741bf",
          700: "#5731ac",
          800: "#48298c",
          900: "#362263",
        },
        ink: {
          50: "#EEEEEE",
          100: "#DADFE6",
          400: "#6B7280",
          700: "#3A4150",
          800: "#2A303D",
          900: "#232837",
          950: "#1A1F29",
        },
        paper: {
          DEFAULT: "#f4effb",
          raised: "#f8f7fb",
        },
        mist: {
          50: "#f8f7fb",
          100: "#f4effb",
          200: "#e6deef",
          300: "#d8c8f1",
          500: "#b59adc",
          600: "#9472cb",
        },
        sage: {
          50: "#EEF4EF",
          200: "#C6DBC9",
          500: "#3F7A5A",
          600: "#33634A",
        },
        rust: {
          50: "#F8ECE8",
          200: "#E4BFB2",
          500: "#B54A3A",
          600: "#973B2E",
        },
      },
    },
  },
  plugins: [],
};