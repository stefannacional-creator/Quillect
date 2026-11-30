/**
 * The script for the landing page demo: a sample brief and the report Quillect "writes" from it,
 * plus a timeline. `stateAt(ms)` turns a point on the timeline into everything the demo shows, so
 * playing, pausing, replaying and jumping to a step are all just choosing a time.
 *
 * It is a scripted sample, not a live run: it makes no request and costs nothing. The figures in
 * it are illustrative.
 */

export const BRIEF = {
  title: "Q3 performance analysis",
  type: "Business Report",
  style: "professional",
  topic: "Summarise the quarter: revenue growth, churn and the plan for Q4.",
} as const;

export interface DemoSection {
  heading: string;
  text: string;
  table?: boolean;
}

export const SECTIONS: DemoSection[] = [
  {
    heading: "Executive summary",
    text: "Revenue grew 12% quarter over quarter, driven by enterprise renewals. Costs stayed flat, which widened the operating margin to 31%.",
  },
  {
    heading: "Results",
    text: "Both headline measures moved the right way.",
    table: true,
  },
  {
    heading: "Risks",
    text: "Renewals are concentrated in a few large accounts, so a delay in two of them would move Q4 revenue.",
  },
  {
    heading: "Outlook for Q4",
    text: "The quarter will focus on faster onboarding and a second pricing tier, with growth expected to hold.",
  },
];

export const TABLE = {
  head: ["Metric", "Q2", "Q3"],
  rows: [
    ["Revenue", "$1.20M", "$1.34M"],
    ["Churn", "3.1%", "2.4%"],
  ],
} as const;

export const STEPS = [
  {
    n: 1,
    title: "Write the brief",
    text: "Give it a title, choose the kind of document and the voice, and say what it should cover. Attach a file if you have source material.",
  },
  {
    n: 2,
    title: "It plans the outline",
    text: "Before any text is written, the agent lays out the sections, so the document has a structure to follow.",
  },
  {
    n: 3,
    title: "It writes each section",
    text: "Each section is written in turn from your brief and any file you attached. You can follow every step as it happens, and stop it at any point.",
  },
  {
    n: 4,
    title: "Take the document",
    text: "Read it on the page, copy it or download it as a PDF. It is saved to your library, ready when you need it again.",
  },
] as const;

// ── timeline, in milliseconds ───────────────────────────────────────────────

const TITLE_START = 400;
const TITLE_CPS = 24;
const TOPIC_START = 2300;
const TOPIC_CPS = 48;
const WRITE_CPS = 90;
const HEADING_PAUSE = 350;
const ROW_MS = 350;

export const TYPE_AT = 1700;
export const STYLE_AT = 2000;
export const READY_AT = TOPIC_START + (BRIEF.topic.length * 1000) / TOPIC_CPS + 150;
export const PRESS_AT = READY_AT + 350;
export const PLAN_START = PRESS_AT + 250;
export const OUTLINE_AT: number[] = SECTIONS.map((_, i) => PLAN_START + 900 + i * 380);
export const PLAN_DONE = OUTLINE_AT[OUTLINE_AT.length - 1] + 500;
export const WRITE_START = PLAN_DONE + 300;

interface Timing {
  start: number;
  textStart: number;
  textEnd: number;
  end: number;
}

let cursor = WRITE_START;
export const TIMING: Timing[] = SECTIONS.map((section) => {
  const start = cursor;
  const textStart = start + HEADING_PAUSE;
  const textEnd = textStart + (section.text.length * 1000) / WRITE_CPS;
  const end = textEnd + (section.table ? ROW_MS * (TABLE.rows.length + 1) : 0);
  cursor = end + 250;
  return { start, textStart, textEnd, end };
});

export const DONE_AT = cursor + 150;
export const DURATION = DONE_AT + 700;

/** Where each step begins (index 1 to 4). Jumping to a step seeks here. */
export const STEP_START: Record<number, number> = { 1: 0, 2: PLAN_START, 3: WRITE_START, 4: DONE_AT };
/** Where each step ends, which is where the next begins. */
export const STEP_END: Record<number, number> = { 1: PLAN_START, 2: WRITE_START, 3: DONE_AT, 4: DURATION };

// ── the state at a moment ───────────────────────────────────────────────────

export interface SectionState {
  headingShown: boolean;
  textLength: number;
  active: boolean;
  done: boolean;
  tableRows: number;
}

export interface DemoState {
  step: 1 | 2 | 3 | 4;
  /** 0 to 1, how far through the current step. */
  progress: number;
  titleLength: number;
  titleTyping: boolean;
  typeChosen: boolean;
  styleChosen: boolean;
  topicLength: number;
  topicTyping: boolean;
  /** The brief is complete and Generate can be pressed. */
  ready: boolean;
  pressed: boolean;
  generating: boolean;
  planning: boolean;
  planned: boolean;
  outlineShown: number;
  sheetTitle: boolean;
  sections: SectionState[];
  done: boolean;
}

const typed = (text: string, start: number, cps: number, ms: number): number =>
  ms <= start ? 0 : Math.min(text.length, Math.floor(((ms - start) * cps) / 1000));

export function stateAt(ms: number): DemoState {
  const done: boolean = ms >= DONE_AT;
  const step: 1 | 2 | 3 | 4 = ms < PLAN_START ? 1 : ms < WRITE_START ? 2 : !done ? 3 : 4;
  const from: number = STEP_START[step];
  const to: number = STEP_END[step];
  const titleLength: number = typed(BRIEF.title, TITLE_START, TITLE_CPS, ms);
  const topicLength: number = typed(BRIEF.topic, TOPIC_START, TOPIC_CPS, ms);

  return {
    step,
    progress: Math.max(0, Math.min(1, (ms - from) / (to - from))),
    titleLength,
    titleTyping: ms >= TITLE_START && titleLength < BRIEF.title.length,
    typeChosen: ms >= TYPE_AT,
    styleChosen: ms >= STYLE_AT,
    topicLength,
    topicTyping: ms >= TOPIC_START && topicLength < BRIEF.topic.length,
    ready: ms >= READY_AT,
    pressed: ms >= PRESS_AT && ms < PRESS_AT + 250,
    generating: ms >= PLAN_START && !done,
    planning: ms >= PLAN_START && ms < PLAN_DONE,
    planned: ms >= PLAN_DONE,
    outlineShown: OUTLINE_AT.filter((t) => ms >= t).length,
    sheetTitle: ms >= WRITE_START,
    sections: SECTIONS.map((section, i) => {
      const t: Timing = TIMING[i];
      return {
        headingShown: ms >= t.start,
        textLength: ms < t.textStart ? 0 : Math.min(section.text.length, Math.floor(((ms - t.textStart) * WRITE_CPS) / 1000)),
        active: ms >= t.start && ms < t.end,
        done: ms >= t.end,
        tableRows: section.table
          ? Math.max(0, Math.min(TABLE.rows.length, Math.floor((ms - t.textEnd) / ROW_MS)))
          : 0,
      };
    }),
    done,
  };
}
