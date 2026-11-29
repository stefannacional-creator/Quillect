import type { Config } from "tailwindcss";

/**
 * Design tokens. One neutral ramp, three text roles, one accent.
 * Use these names in components, never raw palette colours or hex values.
 */
const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: "#f4f4f2", // page background
        paper: "#ffffff", // raised surfaces and the document sheet
        sunken: "#ebebe8", // the desk behind the sheet, code, table headers
        line: "rgb(28 28 26 / 0.1)", // hairlines
        "line-strong": "rgb(28 28 26 / 0.24)", // input borders
        ink: "#1c1c1a", // primary text
        "ink-2": "#55554f", // secondary text
        "ink-3": "#73736d", // muted text (4.5:1 on paper)
        accent: "#c2410c", // editor's red: focus, live state, one number that matters
        danger: "#a61b1b",
        ok: "#2f6b3f",
        warn: "#8a5a00",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        serif: ["var(--font-serif)", "Georgia", "serif"],
      },
      borderRadius: {
        control: "8px",
        card: "12px",
      },
      transitionTimingFunction: {
        out: "cubic-bezier(0.2, 0, 0, 1)",
      },
    },
  },
  plugins: [require("@tailwindcss/typography")],
};

export default config;
