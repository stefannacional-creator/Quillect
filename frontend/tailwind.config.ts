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
        canvas: "#f7f6f3", // page background
        paper: "#ffffff", // raised surfaces and the document sheet
        sunken: "#eceae5", // the desk behind the sheet, code, table headers
        line: "rgb(20 33 61 / 0.1)", // hairlines
        "line-strong": "rgb(20 33 61 / 0.24)", // input borders
        ink: "#14213d", // primary text
        "ink-2": "#4b5468", // secondary text
        "ink-3": "#667085", // muted text (4.5:1 on paper)
        accent: "#28479f", // scholar blue: focus, live state, links, the one thing that matters
        danger: "#b42318",
        ok: "#2f7d5b",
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
