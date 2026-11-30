"use client";

import { useId, useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";

import { emptyRow, type Details, type FieldSpec, type Row } from "@/utils/briefSchemas";

interface Props {
  fields: FieldSpec[];
  value: Details;
  onChange: (next: Details) => void;
  disabled?: boolean;
}

function TextField({ spec, id, value, onChange, disabled }: { spec: FieldSpec; id: string; value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const common = {
    id,
    value,
    disabled,
    maxLength: spec.max,
    placeholder: spec.placeholder,
    onChange: (e: React.ChangeEvent<HTMLInputElement & HTMLTextAreaElement>) => onChange(e.target.value),
    className: "field",
    "aria-required": spec.required || undefined,
  };
  return spec.kind === "textarea" ? <textarea {...common} rows={3} className="field resize-y" /> : <input type="text" {...common} />;
}

function ListField({ spec, id, value, onChange, disabled }: { spec: FieldSpec; id: string; value: string[]; onChange: (v: string[]) => void; disabled?: boolean }) {
  const limit: number = spec.max_items ?? 20;
  const items: string[] = value.length ? value : [""];
  const set = (i: number, text: string): void => onChange(items.map((v, n) => (n === i ? text : v)));
  return (
    <div className="space-y-2">
      {items.map((item, i) => (
        <div key={i} className="flex gap-2">
          <input
            id={i === 0 ? id : undefined}
            aria-label={`${spec.label} ${i + 1}`}
            className="field"
            value={item}
            disabled={disabled}
            maxLength={spec.max_item}
            placeholder={spec.placeholder}
            onChange={(e) => set(i, e.target.value)}
          />
          <button
            type="button"
            className="btn-quiet px-3"
            aria-label={`Remove ${spec.label} ${i + 1}`}
            onClick={() => onChange(items.filter((_, n) => n !== i))}
            disabled={disabled || (items.length === 1 && !item)}
          >
            <X className="icon" strokeWidth={1.5} />
          </button>
        </div>
      ))}
      {items.length >= limit ? (
        <p className="text-xs text-ink-3">You have reached the limit of {limit}.</p>
      ) : (
        <button type="button" className="btn-quiet" onClick={() => onChange([...items, ""])} disabled={disabled}>
          <Plus className="icon" strokeWidth={1.5} /> Add
        </button>
      )}
    </div>
  );
}

function TagField({ spec, id, value, onChange, disabled }: { spec: FieldSpec; id: string; value: string[]; onChange: (v: string[]) => void; disabled?: boolean }) {
  const [text, setText] = useState<string>("");
  const limit: number = spec.max_items ?? 20;
  const add = (raw: string): void => {
    const entries: string[] = raw.split(",").map((s) => s.trim()).filter(Boolean);
    if (!entries.length) return;
    const next: string[] = [...value];
    for (const e of entries) if (!next.includes(e) && next.length < limit) next.push(e);
    onChange(next);
    setText("");
  };
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {value.map((tag) => (
          <span key={tag} className="inline-flex items-center gap-1 rounded-control border border-line-strong px-2 py-1 text-xs text-ink">
            {tag}
            <button type="button" aria-label={`Remove ${tag}`} className="text-ink-3 hover:text-ink" onClick={() => onChange(value.filter((t) => t !== tag))} disabled={disabled}>
              <X className="h-3 w-3" strokeWidth={2} />
            </button>
          </span>
        ))}
      </div>
      <input
        id={id}
        className="field"
        value={text}
        disabled={disabled || value.length >= limit}
        maxLength={spec.max_item}
        placeholder={value.length >= limit ? `Limit of ${limit} reached` : "Type one and press Enter or comma"}
        onChange={(e) => (e.target.value.includes(",") ? add(e.target.value) : setText(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add(text);
          } else if (e.key === "Backspace" && !text && value.length) {
            onChange(value.slice(0, -1));
          }
        }}
        onBlur={() => add(text)}
      />
    </div>
  );
}

function RowsField({ spec, id, value, onChange, disabled }: { spec: FieldSpec; id: string; value: Row[]; onChange: (v: Row[]) => void; disabled?: boolean }) {
  const limit: number = spec.max_items ?? 10;
  const move = (i: number, by: number): void => {
    const next: Row[] = [...value];
    const target: number = i + by;
    if (target < 0 || target >= next.length) return;
    [next[i], next[target]] = [next[target], next[i]];
    onChange(next);
  };
  const subs: FieldSpec[] = spec.fields ?? [];
  return (
    <div className="space-y-3">
      {value.map((row, i) => (
        <fieldset key={i} className="rounded-control border border-line p-3">
          <legend className="px-1 text-xs font-medium text-ink-2">
            {spec.label} {i + 1}
          </legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {subs.map((sub) => (
              <div key={sub.key} className={sub.kind === "textarea" ? "sm:col-span-2" : ""}>
                <label htmlFor={`${id}-${i}-${sub.key}`} className="label">
                  {sub.label}
                  {sub.required && <span className="text-ink-3"> *</span>}
                </label>
                <TextField
                  spec={sub}
                  id={`${id}-${i}-${sub.key}`}
                  value={row[sub.key] ?? ""}
                  disabled={disabled}
                  onChange={(v) => onChange(value.map((r, n) => (n === i ? { ...r, [sub.key]: v } : r)))}
                />
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn-quiet px-3 py-1.5 text-xs" onClick={() => move(i, -1)} disabled={disabled || i === 0} aria-label={`Move ${spec.label} ${i + 1} up`}>
              <ArrowUp className="icon" strokeWidth={1.5} /> Up
            </button>
            <button type="button" className="btn-quiet px-3 py-1.5 text-xs" onClick={() => move(i, 1)} disabled={disabled || i === value.length - 1} aria-label={`Move ${spec.label} ${i + 1} down`}>
              <ArrowDown className="icon" strokeWidth={1.5} /> Down
            </button>
            <button type="button" className="btn-quiet px-3 py-1.5 text-xs" onClick={() => onChange(value.filter((_, n) => n !== i))} disabled={disabled} aria-label={`Remove ${spec.label} ${i + 1}`}>
              <X className="icon" strokeWidth={1.5} /> Remove
            </button>
          </div>
        </fieldset>
      ))}
      {value.length >= limit ? (
        <p className="text-xs text-ink-3">You have reached the limit of {limit}.</p>
      ) : (
        <button type="button" className="btn-quiet" onClick={() => onChange([...value, emptyRow(spec)])} disabled={disabled}>
          <Plus className="icon" strokeWidth={1.5} /> Add {spec.label.toLowerCase()}
        </button>
      )}
    </div>
  );
}

/** Draws the fields of a document type from their definitions. */
export default function DetailsFields({ fields, value, onChange, disabled }: Props) {
  const base: string = useId();
  const set = (key: string, v: unknown): void => onChange({ ...value, [key]: v });
  return (
    <div className="space-y-4">
      {fields.map((spec) => {
        const id: string = `${base}-${spec.key}`;
        const current: unknown = value[spec.key];
        return (
          <div key={spec.key}>
            {spec.kind === "rows" ? (
              <p className="label">{spec.label}{spec.required && <span className="text-ink-3"> *</span>}</p>
            ) : (
              <label htmlFor={id} className="label">
                {spec.label}
                {spec.required && <span className="text-ink-3"> *</span>}
              </label>
            )}
            {spec.kind === "list" && <ListField spec={spec} id={id} value={(current as string[]) ?? []} onChange={(v) => set(spec.key, v)} disabled={disabled} />}
            {spec.kind === "tags" && <TagField spec={spec} id={id} value={(current as string[]) ?? []} onChange={(v) => set(spec.key, v)} disabled={disabled} />}
            {spec.kind === "rows" && <RowsField spec={spec} id={id} value={(current as Row[]) ?? []} onChange={(v) => set(spec.key, v)} disabled={disabled} />}
            {(spec.kind === "text" || spec.kind === "textarea") && (
              <TextField spec={spec} id={id} value={(current as string) ?? ""} onChange={(v) => set(spec.key, v)} disabled={disabled} />
            )}
            {spec.help && <p className="mt-1.5 text-xs text-ink-3">{spec.help}</p>}
          </div>
        );
      })}
    </div>
  );
}
