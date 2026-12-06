"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Download, Search } from "lucide-react";
import { QUALIFICATIONS, QUALIFICATION_SHORT, type Qualification } from "@nis-activity/shared";
import { audit, supabaseBrowser } from "@/lib/supabase/client";
import { csvCell, downloadCsv } from "@/lib/csv";
import type { CountRow } from "@/lib/types";
import { Skeleton } from "./ui";

type Row = { id: number; name: string; total: number } & Record<Qualification, number>;
type SortKey = "name" | "total" | Qualification;

export function DistrictTable({ stateId, stateName, refreshKey }: { stateId: number; stateName: string; refreshKey: number }) {
  const supabase = supabaseBrowser();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ k: SortKey; dir: 1 | -1 }>({ k: "total", dir: -1 });
  const [open, setOpen] = useState<number | null>(null);
  const [taluks, setTaluks] = useState<Record<number, CountRow[]>>({});

  useEffect(() => {
    let live = true;
    (async () => {
      const { data } = await supabase.rpc("count_by", { dim: "district_qualification", f: { state_id: stateId } });
      if (!live) return;
      const map = new Map<number, Row>();
      for (const r of (data as CountRow[] | null) ?? []) {
        const [idStr, qual] = r.key.split("|") as [string, Qualification];
        const id = Number(idStr);
        const row = map.get(id) ?? ({ id, name: r.label, total: 0, ...Object.fromEntries(QUALIFICATIONS.map((x) => [x, 0])) } as Row);
        row[qual] = Number(r.n);
        row.total += Number(r.n);
        map.set(id, row);
      }
      setRows(Array.from(map.values()));
      setTaluks({});
    })();
    return () => {
      live = false;
    };
  }, [stateId, refreshKey, supabase]);

  async function toggle(id: number) {
    if (open === id) return setOpen(null);
    setOpen(id);
    if (!taluks[id]) {
      const { data } = await supabase.rpc("count_by", { dim: "taluk", f: { district_id: id } });
      setTaluks((t) => ({ ...t, [id]: ((data as CountRow[] | null) ?? []).map((r) => ({ ...r, n: Number(r.n) })) }));
    }
  }

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (rows ?? [])
      .filter((r) => !s || r.name.toLowerCase().includes(s))
      .sort((a, b) => (sort.k === "name" ? a.name.localeCompare(b.name) : (a[sort.k] as number) - (b[sort.k] as number)) * sort.dir);
  }, [rows, q, sort]);

  function exportCsv() {
    const header = ["district", "total", ...QUALIFICATIONS.map((x) => QUALIFICATION_SHORT[x])];
    const lines = shown.map((r) => [r.name, r.total, ...QUALIFICATIONS.map((x) => r[x])].map(csvCell).join(","));
    downloadCsv(`nis-districts-${stateName.replace(/\W+/g, "-").toLowerCase()}.csv`, [header.join(","), ...lines].join("\r\n"));
    void audit("export.csv", { kind: "district_counts", filters: { state_id: stateId, search: q || undefined }, row_count: shown.length });
  }

  const th = (k: SortKey, label: string) => (
    <th key={k} className="cursor-pointer select-none px-3 py-2 text-right font-semibold first:text-left" onClick={() => setSort((s) => ({ k, dir: s.k === k ? (s.dir === 1 ? -1 : 1) : k === "name" ? 1 : -1 }))}>
      {label}
      {sort.k === k ? (sort.dir === 1 ? " ↑" : " ↓") : ""}
    </th>
  );

  return (
    <div className="card">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">
          Districts · <span className="text-herb-600 dark:text-herb-300">{stateName}</span>
        </h2>
        <div className="flex gap-2">
          <label className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search district" className="h-9 rounded-lg border border-slate-200 bg-transparent pl-8 pr-3 text-sm dark:border-ink-700" />
          </label>
          <button onClick={exportCsv} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-medium hover:bg-slate-100 dark:border-ink-700 dark:hover:bg-ink-800">
            <Download className="h-4 w-4" /> CSV
          </button>
        </div>
      </div>
      {!rows ? (
        <Skeleton className="h-64" />
      ) : rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">No registrations from {stateName} yet.</p>
      ) : (
        <div className="max-h-[520px] overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-white text-slate-500 dark:bg-ink-850">
              <tr>
                {th("name", "District")}
                {th("total", "Total")}
                {QUALIFICATIONS.map((x) => th(x, QUALIFICATION_SHORT[x]))}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <Fragment key={r.id}>
                  <tr className="cursor-pointer border-t border-slate-100 hover:bg-slate-50 dark:border-ink-700 dark:hover:bg-ink-800" onClick={() => toggle(r.id)}>
                    <td className="px-3 py-2 font-medium">
                      {open === r.id ? <ChevronDown className="mr-1 inline h-4 w-4" /> : <ChevronRight className="mr-1 inline h-4 w-4" />}
                      {r.name}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">{r.total}</td>
                    {QUALIFICATIONS.map((x) => (
                      <td key={x} className="px-3 py-2 text-right tabular-nums text-slate-600 dark:text-slate-300">
                        {r[x] || "·"}
                      </td>
                    ))}
                  </tr>
                  {open === r.id && (
                    <tr className="bg-slate-50 dark:bg-ink-900">
                      <td colSpan={2 + QUALIFICATIONS.length} className="px-8 py-3">
                        {!taluks[r.id] ? (
                          <Skeleton className="h-6 w-48" />
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {taluks[r.id]!.map((t) => (
                              <span key={t.key} className="rounded-full border border-slate-200 px-3 py-1 text-xs dark:border-ink-700">
                                {t.label} <b className="ml-1 tabular-nums">{t.n}</b>
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
