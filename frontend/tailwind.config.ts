import type { Config } from "tailwindcss";

// Every colour is a CSS variable (see globals.css) so one class works in both the
// light and dark theme. Use these names (bg-surface, text-muted, bg-primary ...)
// and never raw palette colours like zinc-500 or emerald-700.
const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: token("bg"),
        surface: token("surface"),
        "surface-2": token("surface-2"),
        border: token("border"),
        "border-strong": token("border-strong"),
        fg: token("fg"),
        muted: token("muted"),
        subtle: token("subtle"),
        primary: {
          DEFAULT: token("primary"),
          hover: token("primary-hover"),
          fg: token("primary-fg"),
          soft: token("primary-soft"),
        },
        accent: { DEFAULT: token("accent"), soft: token("accent-soft") },
        success: { DEFAULT: token("success"), soft: token("success-soft") },
        danger: { DEFAULT: token("danger"), soft: token("danger-soft") },
      },
      borderColor: { DEFAULT: token("border") },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        serif: ["var(--font-serif)", "Georgia", "ui-serif", "serif"],
      },
      boxShadow: {
        card: "0 1px 2px rgb(var(--shadow) / 0.06), 0 1px 1px rgb(var(--shadow) / 0.04)",
        pop: "0 16px 40px rgb(var(--shadow) / 0.16)",
      },
      keyframes: {
        "fade-up": {
          from: { opacity: "0", transform: "translateY(10px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "slide-in": {
          from: { opacity: "0", transform: "translateY(8px) scale(0.98)" },
          to: { opacity: "1", transform: "translateY(0) scale(1)" },
        },
      },
      animation: {
        "fade-up": "fade-up 420ms ease both",
        "slide-in": "slide-in 180ms ease both",
      },
      typography: {
        quillect: {
          css: {
            "--tw-prose-body": "rgb(var(--fg))",
            "--tw-prose-headings": "rgb(var(--fg))",
            "--tw-prose-lead": "rgb(var(--muted))",
            "--tw-prose-links": "rgb(var(--primary))",
            "--tw-prose-bold": "rgb(var(--fg))",
            "--tw-prose-counters": "rgb(var(--subtle))",
            "--tw-prose-bullets": "rgb(var(--border-strong))",
            "--tw-prose-hr": "rgb(var(--border))",
            "--tw-prose-quotes": "rgb(var(--fg))",
            "--tw-prose-quote-borders": "rgb(var(--primary))",
            "--tw-prose-captions": "rgb(var(--muted))",
            "--tw-prose-code": "rgb(var(--fg))",
            "--tw-prose-pre-code": "rgb(var(--fg))",
            "--tw-prose-pre-bg": "rgb(var(--surface-2))",
            "--tw-prose-th-borders": "rgb(var(--border-strong))",
            "--tw-prose-td-borders": "rgb(var(--border))",
            fontFamily: "var(--font-serif), Georgia, serif",
            lineHeight: "1.75",
            "h1, h2, h3, h4": { fontWeight: "600", letterSpacing: "-0.01em" },
            a: { textDecoration: "underline", textUnderlineOffset: "3px" },
            "code::before": { content: '""' },
            "code::after": { content: '""' },
            code: {
              backgroundColor: "rgb(var(--surface-2))",
              padding: "0.15rem 0.35rem",
              borderRadius: "0.35rem",
              fontWeight: "500",
            },
            "pre code": { backgroundColor: "transparent", padding: "0" },
            pre: { border: "1px solid rgb(var(--border))", borderRadius: "0.75rem" },
            blockquote: { fontStyle: "normal" },
          },
        },
      },
    },
  },
  plugins: [require("@tailwindcss/typography")],
};

export default config;
