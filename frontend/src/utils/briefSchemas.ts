/** The fields each document type asks for. The backend defines them (services/brief_service.py) and serves them. */

import { apiFetch } from "@/utils/apiClient";

export type FieldKind = "text" | "textarea" | "list" | "tags" | "rows";

export interface FieldSpec {
  key: string;
  label: string;
  kind: FieldKind;
  required: boolean;
  max?: number;
  max_items?: number;
  max_item?: number;
  placeholder?: string;
  help?: string;
  fields?: FieldSpec[];
}

export interface TypeSchema {
  intro?: string;
  fields: FieldSpec[];
}

export interface BriefSchemas {
  schemas: Record<string, TypeSchema>;
  generic: FieldSpec[];
}

export type Details = Record<string, unknown>;
export type Row = Record<string, string>;

let cached: Promise<BriefSchemas> | null = null;

/** Loaded once per page visit. A failure is not cached, so the next open tries again. */
export function fetchBriefSchemas(token: string): Promise<BriefSchemas> {
  if (!cached) {
    cached = apiFetch<BriefSchemas>("/api/generate/brief-schemas", { token });
    cached.catch(() => {
      cached = null;
    });
  }
  return cached;
}

export function schemaFor(all: BriefSchemas, documentType: string): { fields: FieldSpec[]; intro?: string; generic: boolean } {
  const own: TypeSchema | undefined = all.schemas[documentType];
  return own ? { fields: own.fields, intro: own.intro, generic: false } : { fields: all.generic, generic: true };
}

/** An empty value for a field, so the form always has something to show. */
export function emptyFor(spec: FieldSpec): string | string[] | Row[] {
  if (spec.kind === "list" || spec.kind === "tags") return [];
  if (spec.kind === "rows") return [];
  return "";
}

export function emptyRow(spec: FieldSpec): Row {
  return Object.fromEntries((spec.fields ?? []).map((f) => [f.key, ""]));
}

/** Messages for required fields that are empty, so the form can say what is missing before it sends. */
export function missingFields(fields: FieldSpec[], details: Details): string[] {
  const out: string[] = [];
  for (const spec of fields) {
    const value: unknown = details[spec.key];
    if (spec.kind === "rows") {
      const rows: Row[] = ((value as Row[]) ?? []).filter((r) => Object.values(r).some((v) => v.trim()));
      rows.forEach((row, index) => {
        for (const sub of spec.fields ?? []) {
          if (sub.required && !row[sub.key]?.trim()) out.push(`${spec.label} ${index + 1}: ${sub.label} is required.`);
        }
      });
      if (spec.required && rows.length === 0) out.push(`${spec.label} is required.`);
    } else if (spec.kind === "list" || spec.kind === "tags") {
      if (spec.required && !((value as string[]) ?? []).some((v) => v.trim())) out.push(`${spec.label} is required.`);
    } else if (spec.required && !String(value ?? "").trim()) {
      out.push(`${spec.label} is required.`);
    }
  }
  return out;
}

/** Total characters across all details, to show against the 20,000 limit. */
export function detailsSize(value: unknown): number {
  if (typeof value === "string") return value.length;
  if (Array.isArray(value)) return value.reduce((n: number, v) => n + detailsSize(v), 0);
  if (value && typeof value === "object") return Object.values(value).reduce((n: number, v) => n + detailsSize(v), 0);
  return 0;
}

export const MAX_DETAILS_CHARS = 20_000;
