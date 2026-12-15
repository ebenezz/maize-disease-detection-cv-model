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
        forest: {
          50: "#f4f7f2",
          100: "#e6efe3",
          600: "#2d6a4f",
          700: "#1b4332",
        },
      },
    },
  },
  plugins: [],
};

export default config;
