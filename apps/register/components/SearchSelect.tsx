"use client";

import { useId, useMemo, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { useLang } from "@/lib/lang";

export type Option = { id: number; name: string; name_ta: string | null };

export function optionLabel(o: Option, lang: "en" | "ta") {
  return lang === "ta" && o.name_ta ? o.name_ta : o.name;
}

/** Inline searchable list (no floating popover: easier on small phones). */
export function SearchSelect({
  label,
  options,
  value,
  onChange,
  error,
  disabled,
}: {
  label: string;
  options: Option[];
  value: number | null;
  onChange: (id: number) => void;
  error?: string;
  disabled?: boolean;
}) {
  const { t, lang } = useLang();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const id = useId();
  const selected = options.find((o) => o.id === value) ?? null;

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return options;
    return options.filter((o) => o.name.toLowerCase().includes(s) || (o.name_ta ?? "").includes(q.trim()));
  }, [q, options]);

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-medium text-herb-900">
        {label}
      </label>
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-invalid={!!error}
        onClick={() => setOpen((v) => !v)}
        className={`flex h-13 w-full items-center justify-between rounded-xl border bg-white px-4 text-left text-base disabled:opacity-50 ${
          error ? "border-red-600" : "border-herb-200"
        }`}
      >
        <span className={selected ? "text-herb-900" : "text-herb-800/50"}>
          {selected ? (
            <>
              {optionLabel(selected, lang)}
              {lang === "ta" && selected.name_ta ? <span className="ml-2 text-sm text-herb-800/60">{selected.name}</span> : null}
            </>
          ) : (
            t("f.select")
          )}
        </span>
        <ChevronDown className={`h-5 w-5 text-herb-600 transition ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && (
        <div className="mt-2 rounded-xl border border-herb-200 bg-white p-2 shadow-sm">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-herb-600" aria-hidden />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("f.search")}
              aria-label={t("f.search")}
              className="h-11 w-full rounded-lg border border-herb-100 bg-ivory pl-9 pr-3 text-base outline-none focus:border-herb-500"
            />
          </div>
          <ul role="listbox" aria-label={label} className="mt-2 max-h-64 overflow-y-auto">
            {filtered.length === 0 && <li className="px-3 py-3 text-sm text-herb-800/60">{t("f.no_match")}</li>}
            {filtered.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={o.id === value}
                  onClick={() => {
                    onChange(o.id);
                    setOpen(false);
                    setQ("");
                  }}
                  className="flex min-h-12 w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-herb-50"
                >
                  <span>
                    {optionLabel(o, lang)}
                    {lang === "ta" && o.name_ta ? <span className="ml-2 text-sm text-herb-800/60">{o.name}</span> : null}
                  </span>
                  {o.id === value && <Check className="h-4 w-4 text-herb-600" aria-hidden />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-1.5 text-sm font-medium text-red-700">
          {t(error)}
        </p>
      )}
    </div>
  );
}
