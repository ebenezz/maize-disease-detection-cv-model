import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Strict 3-color palette:
        // 1. Primary: Forest Green
        forest: {
          50: "#f4f7f2",
          100: "#e6efe3",
          500: "#40916c",
          600: "#2d6a4f",
          700: "#1b4332",
          800: "#122e22",
          900: "#111614",
        },
        // 2. Accent: Harvest Amber (amber-600 / amber-100)
        // 3. Alert: Crimson Rose (rose-600 / rose-100)
      },
    },
  },
  plugins: [],
};

export default config;
