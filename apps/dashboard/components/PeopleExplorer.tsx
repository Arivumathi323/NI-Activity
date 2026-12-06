"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, LayoutGrid, Loader2, Search, Table2 } from "lucide-react";
import {
  GENDERS,
  GENDER_LABELS,
  QUALIFICATIONS,
  QUALIFICATION_LABELS,
  QUALIFICATION_SHORT,
  SERVICE_LABELS,
  SERVICE_TYPES,
  TITLE_LABELS,
} from "@nis-activity/shared";
import { audit, supabaseBrowser } from "@/lib/supabase/client";
import { downloadCsv, peopleCsv } from "@/lib/csv";
import { PERSON_COLUMNS, type DistrictRow, type Filters, type Person, type StateRow } from "@/lib/types";
import { PersonPhoto, Sensitive, Skeleton } from "./ui";

const PAGE = 25;
const EXPORT_MAX = 25_000;

function clean(f: Filters): Filters {
  return Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined && v !== "" && !(Array.isArray(v) && !v.length))) as Filters;
}

export function PeopleExplorer({
  states,
  districts,
  onOpen,
  refreshKey,
}: {
  states: StateRow[];
  districts: DistrictRow[];
  onOpen: (p: Person) => void;
  refreshKey: number;
}) {
  const supabase = supabaseBrowser();
  const stateMap = useMemo(() => new Map(states.map((s) => [s.id, s])), [states]);
  const districtMap = useMemo(() => new Map(districts.map((d) => [d.id, d])), [districts]);
  const [f, setF] = useState<Filters>({});
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [view, setView] = useState<"table" | "cards">("table");
  const [rows, setRows] = useState<Person[] | null>(null);
  const [count, setCount] = useState(0);
  const [exporting, setExporting] = useState(false);

  // debounce the text search
  useEffect(() => {
    const id = setTimeout(() => {
      setF((x) => ({ ...x, search: search.trim() || undefined }));
      setPage(0);
    }, 350);
    return () => clearTimeout(id);
  }, [search]);

  const filters = useMemo(() => clean(f), [f]);

  const load = useCallback(async () => {
    setRows(null);
    const { data, count: c } = await supabase
      .rpc("reg_filter", { f: filters }, { count: "exact" })
      .select(PERSON_COLUMNS)
      .order("created_at", { ascending: false })
      .range(page * PAGE, page * PAGE + PAGE - 1);
    setRows((data as unknown as Person[]) ?? []);
    setCount(c ?? 0);
  }, [filters, page, supabase]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const set = (patch: Partial<Filters>) => {
    setF((x) => ({ ...x, ...patch }));
    setPage(0);
  };

  async function exportAll() {
    setExporting(true);
    try {
      const all: Person[] = [];
      for (let from = 0; from < EXPORT_MAX; from += 1000) {
        const { data } = await supabase.rpc("reg_filter", { f: filters }).select(PERSON_COLUMNS).order("created_at", { ascending: false }).range(from, from + 999);
        const batch = (data as unknown as Person[]) ?? [];
        all.push(...batch);
        if (batch.length < 1000) break;
      }
      downloadCsv(`nis-people-${new Date().toISOString().slice(0, 10)}.csv`, peopleCsv(all, stateMap, districtMap));
      await audit("export.csv", { kind: "people", filters, row_count: all.length });
    } finally {
      setExporting(false);
    }
  }

  const stateDistricts = districts.filter((d) => d.state_id === f.state_id);
  const sel = "h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm dark:border-ink-700 dark:bg-ink-900";
  const pages = Math.max(1, Math.ceil(count / PAGE));

  return (
    <div className="card">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">
          People explorer <span className="ml-1 text-sm font-normal text-slate-500">{count.toLocaleString("en-IN")} matching</span>
        </h2>
        <div className="flex gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-ink-700">
            <button onClick={() => setView("table")} className={`rounded-md px-2 py-1 ${view === "table" ? "bg-slate-200 dark:bg-ink-700" : ""}`} aria-label="Table view">
              <Table2 className="h-4 w-4" />
            </button>
            <button onClick={() => setView("cards")} className={`rounded-md px-2 py-1 ${view === "cards" ? "bg-slate-200 dark:bg-ink-700" : ""}`} aria-label="Card view">
              <LayoutGrid className="h-4 w-4" />
            </button>
          </div>
          <button onClick={exportAll} disabled={exporting || count === 0} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-medium hover:bg-slate-100 disabled:opacity-50 dark:border-ink-700 dark:hover:bg-ink-800">
            {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Export CSV
          </button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <label className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or register no." className={`${sel} w-52 pl-8`} />
        </label>
        <select className={sel} value={f.state_id ?? ""} onChange={(e) => set({ state_id: e.target.value ? Number(e.target.value) : undefined, district_id: undefined })}>
          <option value="">All states</option>
          {states.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <select className={sel} value={f.district_id ?? ""} disabled={!f.state_id} onChange={(e) => set({ district_id: e.target.value ? Number(e.target.value) : undefined })}>
          <option value="">All districts</option>
          {stateDistricts.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
        <input className={`${sel} w-36`} placeholder="Taluk / village" value={f.taluk_contains ?? ""} onChange={(e) => set({ taluk_contains: e.target.value || undefined })} />
        <select className={sel} value={f.qualifications?.[0] ?? ""} onChange={(e) => set({ qualifications: e.target.value ? [e.target.value as (typeof QUALIFICATIONS)[number]] : undefined })}>
          <option value="">All qualifications</option>
          {QUALIFICATIONS.map((x) => (
            <option key={x} value={x}>{QUALIFICATION_LABELS[x]}</option>
          ))}
        </select>
        <select className={sel} value={f.service_type ?? ""} onChange={(e) => set({ service_type: (e.target.value || undefined) as Filters["service_type"] })}>
          <option value="">All services</option>
          {SERVICE_TYPES.map((x) => (
            <option key={x} value={x}>{SERVICE_LABELS[x]}</option>
          ))}
        </select>
        <select className={sel} value={f.gender ?? ""} onChange={(e) => set({ gender: (e.target.value || undefined) as Filters["gender"] })}>
          <option value="">All genders</option>
          {GENDERS.map((x) => (
            <option key={x} value={x}>{GENDER_LABELS[x]}</option>
          ))}
        </select>
        <input className={`${sel} w-20`} inputMode="numeric" placeholder="Age ≥" value={f.age_min ?? ""} onChange={(e) => set({ age_min: e.target.value ? Number(e.target.value.replace(/\D/g, "")) : undefined })} />
        <input className={`${sel} w-20`} inputMode="numeric" placeholder="Age ≤" value={f.age_max ?? ""} onChange={(e) => set({ age_max: e.target.value ? Number(e.target.value.replace(/\D/g, "")) : undefined })} />
        {Object.keys(filters).length > 0 && (
          <button
            className="h-9 px-2 text-sm text-herb-600 underline dark:text-herb-300"
            onClick={() => {
              setF({});
              setSearch("");
              setPage(0);
            }}
          >
            Clear
          </button>
        )}
      </div>

      {!rows ? (
        <Skeleton className="h-80" />
      ) : rows.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-500">Nobody matches these filters.</p>
      ) : view === "table" ? (
        <div className="overflow-x-auto">
          <PeopleTable rows={rows} states={stateMap} districts={districtMap} onOpen={onOpen} />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {rows.map((p) => (
            <button key={p.id} onClick={() => onOpen(p)} className="flex flex-col items-center rounded-2xl border border-slate-200 p-4 text-center hover:border-herb-400 dark:border-ink-700">
              <PersonPhoto path={p.photo_path} name={p.full_name} size={88} />
              <span className="mt-3 font-semibold">{TITLE_LABELS[p.title]}. {p.full_name}</span>
              <span className="text-xs text-slate-500">{QUALIFICATION_LABELS[p.qualification]}</span>
              <span className="mt-1 font-mono text-xs"><Sensitive kind="regno" value={p.register_number} /></span>
              <span className="mt-1 text-xs text-slate-500">{p.taluk_village}, {districtMap.get(p.district_id)?.name}</span>
            </button>
          ))}
        </div>
      )}

      <div className="mt-4 flex items-center justify-end gap-3 text-sm">
        <button disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-40 dark:border-ink-700">
          Previous
        </button>
        <span className="tabular-nums text-slate-500">
          Page {page + 1} / {pages}
        </span>
        <button disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-40 dark:border-ink-700">
          Next
        </button>
      </div>
    </div>
  );
}

export function PeopleTable({
  rows,
  states,
  districts,
  onOpen,
}: {
  rows: Person[];
  states: Map<number, StateRow>;
  districts: Map<number, DistrictRow>;
  onOpen: (p: Person) => void;
}) {
  return (
    <table className="w-full min-w-[820px] text-sm">
      <thead className="text-left text-slate-500">
        <tr>
          <th className="px-2 py-2 font-semibold">Person</th>
          <th className="px-2 py-2 font-semibold">Qualification</th>
          <th className="px-2 py-2 font-semibold">Register no.</th>
          <th className="px-2 py-2 font-semibold">Phone</th>
          <th className="px-2 py-2 font-semibold">Location</th>
          <th className="px-2 py-2 text-right font-semibold">Age</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((p) => (
          <tr key={p.id} onClick={() => onOpen(p)} className="cursor-pointer border-t border-slate-100 hover:bg-slate-50 dark:border-ink-700 dark:hover:bg-ink-800">
            <td className="px-2 py-2">
              <span className="flex items-center gap-2.5">
                <PersonPhoto path={p.photo_path} name={p.full_name} size={34} />
                <span>
                  <span className="block font-medium">{TITLE_LABELS[p.title]}. {p.full_name}</span>
                  <span className="block text-xs text-slate-500">{GENDER_LABELS[p.gender]}{p.is_demo ? " · demo" : ""}</span>
                </span>
              </span>
            </td>
            <td className="px-2 py-2">{QUALIFICATION_SHORT[p.qualification]}</td>
            <td className="px-2 py-2 font-mono text-xs"><Sensitive kind="regno" value={p.register_number} /></td>
            <td className="px-2 py-2 font-mono text-xs"><Sensitive kind="phone" value={p.phone} /></td>
            <td className="px-2 py-2">
              {p.taluk_village}, {districts.get(p.district_id)?.name}
              <span className="block text-xs text-slate-500">{states.get(p.state_id)?.name}</span>
            </td>
            <td className="px-2 py-2 text-right tabular-nums">{p.age}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
