/**
 * The choices offered for a new document. The backend validates saved defaults against the same
 * lists (backend/constants.py); a backend test fails if the two drift apart.
 */

export const DOCUMENT_TYPES: readonly string[] = [
  "Business Report",
  "Technical Document",
  "Research Paper",
  "Project Proposal",
  "User Guide / Tutorial",
  "Business Plan",
  "White Paper",
  "Case Study",
  "Executive Summary",
  "Meeting Minutes",
  "Marketing Strategy",
  "Product Specification",
  "Resume (ATS)",
];

export const STYLES: readonly string[] = [
  "professional",
  "academic",
  "technical",
  "persuasive",
  "casual",
];

/** What the form starts with when the user has not saved their own defaults. */
export const DEFAULT_DOCUMENT_TYPE = "Business Report";
export const DEFAULT_STYLE = "professional";
