import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: "#142B45",
          50: "#F2F5F9",
          100: "#E3EAF1",
          200: "#C7D4E2",
          300: "#9DB1C7",
          400: "#6B87A3",
          500: "#3F5F80",
          600: "#28486A",
          700: "#1B3653",
          800: "#142B45",
          900: "#0C1B2C",
        },
        winter: {
          DEFAULT: "#477DA8",
          50: "#EFF5FA",
          100: "#DCEAF4",
          200: "#BFD7E9",
          300: "#98BCD8",
          400: "#6D9DC4",
          500: "#477DA8",
          600: "#39678D",
          700: "#2D5270",
        },
        accent: {
          DEFAULT: "#F2A65A",
          50: "#FEF6EC",
          100: "#FDEAD2",
          200: "#FBD6A6",
          300: "#F7BE7D",
          400: "#F2A65A",
          500: "#E18B34",
          600: "#BC6E24",
        },
        canvas: "#F7F9FC",
        ink: {
          DEFAULT: "#142B45",
          muted: "#566E85",
          soft: "#7D92A5",
        },
        success: {
          DEFAULT: "#2E8F65",
          50: "#ECF7F1",
          100: "#D5EEDF",
          600: "#2E8F65",
          700: "#1F6B4A",
        },
        danger: {
          DEFAULT: "#C4453D",
          50: "#FCEFED",
          100: "#F8DCD8",
          600: "#C4453D",
          700: "#9C342D",
        },
        warning: {
          DEFAULT: "#B97A1C",
          50: "#FDF6E8",
          100: "#F9E9C8",
        },
      },
      fontFamily: {
        sans: [
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
      },
      boxShadow: {
        card: "0 1px 2px rgba(20, 43, 69, 0.04), 0 10px 28px -18px rgba(20, 43, 69, 0.25)",
        lifted: "0 2px 4px rgba(20, 43, 69, 0.05), 0 18px 42px -22px rgba(20, 43, 69, 0.35)",
      },
      borderRadius: {
        xl2: "1.125rem",
      },
      keyframes: {
        "fade-in": {
          from: { opacity: "0", transform: "translateY(4px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "fade-in": "fade-in 180ms ease-out",
      },
    },
  },
  plugins: [],
};

export default config;
