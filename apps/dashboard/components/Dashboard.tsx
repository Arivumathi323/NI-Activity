"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bot, Eye, EyeOff, LogOut, Moon, QrCode, Sun, Trash2 } from "lucide-react";
import { AGE_GROUPS, GENDER_LABELS, QUALIFICATION_LABELS, SERVICE_LABELS, TAMIL_NADU_STATE_ID, type Gender, type Qualification, type ServiceType } from "@nis-activity/shared";
import { audit, supabaseBrowser } from "@/lib/supabase/client";
import { PERSON_COLUMNS, type CountRow, type DistrictRow, type Person, type StateRow, type Summary } from "@/lib/types";
import { AnimatedNumber, PresentationProvider, Skeleton, usePresentation } from "./ui";
import { DailyLine, HBars, type Datum } from "./Charts";
import { LiveFeed, type FeedItem } from "./LiveFeed";
import { DistrictTable } from "./DistrictTable";
import { PeopleExplorer } from "./PeopleExplorer";
import { ProfileDrawer } from "./ProfileDrawer";
import { ChatPanel } from "./ChatPanel";

const IDLE_MS = 30 * 60 * 1000;

type Breakdowns = { qualification: Datum[]; service: Datum[]; gender: Datum[]; age: Datum[]; state: Datum[]; days: { day: string; n: number }[] };

export function Dashboard() {
  return (
    <PresentationProvider>
      <DashboardInner />
    </PresentationProvider>
  );
}

async function logout(reason: "user" | "idle") {
  await audit("dashboard.logout", { reason });
  await supabaseBrowser().auth.signOut();
  window.location.replace(reason === "idle" ? "/login?r=timeout" : "/login");
}

function useIdleLogout() {
  const last = useRef(Date.now());
  const lastPing = useRef(0);
  useEffect(() => {
    const bump = () => {
      last.current = Date.now();
      if (Date.now() - lastPing.current > 5 * 60 * 1000) {
        lastPing.current = Date.now();
        void fetch("/api/heartbeat", { method: "POST" });
      }
    };
    const events = ["pointerdown", "keydown", "wheel", "touchstart", "mousemove"] as const;
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const id = setInterval(() => {
      if (Date.now() - last.current > IDLE_MS) void logout("idle");
    }, 30_000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, bump));
      clearInterval(id);
    };
  }, []);
}

function DashboardInner() {
  const supabase = supabaseBrowser();
  const { present, setPresent } = usePresentation();
  useIdleLogout();

  const [states, setStates] = useState<StateRow[]>([]);
  const [districts, setDistricts] = useState<DistrictRow[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [bd, setBd] = useState<Breakdowns | null>(null);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [selectedState, setSelectedState] = useState<number>(TAMIL_NADU_STATE_ID);
  const [open, setOpen] = useState<Person | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [chatOpen, setChatOpen] = useState(false);
  const [dark, setDark] = useState(true);
  const [cleanupMsg, setCleanupMsg] = useState<string | null>(null);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  const stateMap = useMemo(() => new Map(states.map((s) => [s.id, s])), [states]);
  const districtMap = useMemo(() => new Map(districts.map((d) => [d.id, d])), [districts]);

  const loadStats = useCallback(async () => {
    const cb = (dim: string) => supabase.rpc("count_by", { dim, f: {} }).then((r) => ((r.data as CountRow[] | null) ?? []).map((x) => ({ ...x, n: Number(x.n) })));
    const [s, q, sv, g, a, st, d] = await Promise.all([
      supabase.rpc("reg_summary", { f: {} }).then((r) => r.data as Summary | null),
      cb("qualification"),
      cb("service_type"),
      cb("gender"),
      cb("age_group"),
      cb("state"),
      supabase.rpc("count_by", { dim: "day", f: { since: new Date(Date.now() - 29 * 86400_000).toISOString() } }).then((r) => (r.data as CountRow[] | null) ?? []),
    ]);
    if (s) setSummary(s);
    const order = <T extends string>(rows: CountRow[], keys: readonly T[], labels: Record<T, string>) =>
      keys.map((k) => ({ key: k, label: labels[k], n: rows.find((r) => r.key === k)?.n ?? 0 }));
    setBd({
      qualification: order(q, Object.keys(QUALIFICATION_LABELS) as Qualification[], QUALIFICATION_LABELS),
      service: order(sv, Object.keys(SERVICE_LABELS) as ServiceType[], SERVICE_LABELS),
      gender: order(g, Object.keys(GENDER_LABELS) as Gender[], GENDER_LABELS),
      age: AGE_GROUPS.map((k) => ({ key: k, label: k, n: a.find((r) => r.key === k)?.n ?? 0 })),
      state: st,
      days: fillDays(d),
    });
  }, [supabase]);

  // initial load
  useEffect(() => {
    (async () => {
      const [s, d, f] = await Promise.all([
        supabase.from("states").select("id,name,name_ta").order("name"),
        supabase.from("districts").select("id,state_id,name,name_ta").order("name").limit(2000),
        supabase.from("registrations").select(PERSON_COLUMNS).order("created_at", { ascending: false }).limit(12),
      ]);
      setStates((s.data as StateRow[]) ?? []);
      setDistricts((d.data as DistrictRow[]) ?? []);
      setFeed(((f.data as unknown as Person[]) ?? []).map((p) => ({ ...p })));
    })();
    void loadStats();
  }, [supabase, loadStats]);

  // realtime: RLS means only an owner with TOTP receives these events
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    // Cleanup can run before setAuth() resolves (React StrictMode mounts effects twice in dev).
    // Without this flag the first channel is never removed, and supabase.channel() hands the
    // already-subscribed channel back on the second run, so .on() throws. A per-mount topic
    // name also keeps two mounts from ever sharing one channel.
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    (async () => {
      await supabase.realtime.setAuth();
      if (cancelled) return;
      channel = supabase
        .channel(`registrations-live-${crypto.randomUUID()}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "registrations" }, (payload) => {
          const p = payload.new as Person;
          setFeed((cur) => [{ ...p, _new: true }, ...cur.filter((x) => x.id !== p.id).map((x) => ({ ...x, _new: false }))].slice(0, 12));
          setSummary((s) => (s ? { ...s, total: s.total + 1, today: s.today + 1, last_7_days: s.last_7_days + 1 } : s));
          if (refreshTimer.current) clearTimeout(refreshTimer.current);
          refreshTimer.current = setTimeout(() => {
            void loadStats();
            setRefreshKey((k) => k + 1);
          }, 1500);
        })
        .subscribe();
    })();
    return () => {
      cancelled = true;
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [supabase, loadStats]);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("nis-theme", next ? "dark" : "light");
    } catch {
      /* ignore */
    }
  }

  async function cleanup() {
    setCleanupMsg("Cleaning…");
    const res = await fetch("/api/cleanup", { method: "POST" });
    const j = (await res.json().catch(() => null)) as { found?: number; removed?: number } | null;
    setCleanupMsg(res.ok && j ? `Removed ${j.removed} orphan photo(s)` : "Cleanup failed");
    setTimeout(() => setCleanupMsg(null), 4000);
  }

  const stateName = stateMap.get(selectedState)?.name ?? "Tamil Nadu";
  const kpis: [string, number | undefined][] = [
    ["Total registrations", summary?.total],
    ["Today", summary?.today],
    ["Last 7 days", summary?.last_7_days],
    ["States covered", summary?.states],
    ["Districts covered", summary?.districts],
  ];

  const btn = "inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-medium hover:bg-slate-100 dark:border-ink-700 dark:hover:bg-ink-800";

  return (
    <div className={`transition-[padding] ${chatOpen ? "xl:pr-[460px]" : ""}`}>
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/85 backdrop-blur dark:border-ink-700 dark:bg-ink-950/85">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-3 px-5 py-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" className="h-10 w-10 rounded-full bg-white p-0.5" />
          <div className="mr-auto">
            <p className="font-bold leading-tight">NIS Activity</p>
            <p className="text-xs text-slate-500">National Institute of Siddha · registrations</p>
          </div>
          {summary && summary.demo > 0 && (
            <span className="rounded-full bg-amber-500/20 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300" title={`${summary.demo} demo rows`}>
              Demo data
            </span>
          )}
          <button
            onClick={() => setPresent(!present)}
            className={`${btn} ${present ? "border-gold/60 text-amber-700 dark:text-gold-light" : ""}`}
            title="Masks phone, email and register number, and blurs photos"
          >
            {present ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />} Presentation {present ? "on" : "off"}
          </button>
          <button onClick={toggleTheme} className={btn} aria-label="Toggle theme">
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <a href="/qr" className={btn}>
            <QrCode className="h-4 w-4" /> QR
          </a>
          <button onClick={() => setChatOpen((v) => !v)} className={`${btn} ${chatOpen ? "bg-herb-500 text-white hover:bg-herb-400" : ""}`}>
            <Bot className="h-4 w-4" /> Ask AI
          </button>
          <button onClick={() => void logout("user")} className={btn} aria-label="Sign out">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] space-y-5 px-5 py-5">
        <section className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
          {kpis.map(([label, v], i) => (
            <div key={label} className={`card ${i === 0 ? "col-span-2 bg-gradient-to-br from-herb-700 to-herb-900 text-white md:col-span-1 dark:from-herb-700 dark:to-ink-850" : ""}`}>
              <p className={`text-sm ${i === 0 ? "text-gold-light" : "text-slate-500"}`}>{label}</p>
              {v === undefined ? <Skeleton className="mt-2 h-10 w-24" /> : <AnimatedNumber value={v} className={`mt-1 block font-bold ${i === 0 ? "text-5xl" : "text-4xl"}`} />}
            </div>
          ))}
        </section>

        <section className="grid gap-5 lg:grid-cols-3">
          <div className="lg:row-span-2">
            <LiveFeed items={feed} districts={districtMap} onOpen={setOpen} />
          </div>
          <div className="card">
            <h2 className="mb-1 font-semibold">State-wise</h2>
            <p className="mb-3 text-xs text-slate-500">Click a state to see its districts below</p>
            {bd ? (
              <div className="max-h-[300px] overflow-y-auto">
                <HBars data={bd.state} selectedKey={String(selectedState)} onSelect={(d) => setSelectedState(Number(d.key))} labelWidth={130} />
              </div>
            ) : (
              <Skeleton className="h-60" />
            )}
          </div>
          <div className="card">
            <h2 className="mb-3 font-semibold">Registrations over time <span className="text-xs font-normal text-slate-500">(last 30 days)</span></h2>
            {bd ? <DailyLine data={bd.days} /> : <Skeleton className="h-56" />}
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:col-span-2">
            {(
              [
                ["Qualification", bd?.qualification, 150],
                ["Service", bd?.service, 110],
                ["Gender", bd?.gender, 130],
                ["Age group", bd?.age, 70],
              ] as const
            ).map(([title, data, w]) => (
              <div key={title} className="card">
                <h2 className="mb-2 font-semibold">{title}</h2>
                {data ? <HBars data={data as Datum[]} labelWidth={w} /> : <Skeleton className="h-36" />}
              </div>
            ))}
          </div>
        </section>

        <DistrictTable stateId={selectedState} stateName={stateName} refreshKey={refreshKey} />

        <PeopleExplorer states={states} districts={districts} onOpen={setOpen} refreshKey={refreshKey} />

        <footer className="flex flex-wrap items-center justify-between gap-3 pb-6 text-xs text-slate-500">
          <span>Built by Aarvan Labs · all access is logged · photos via 5-minute signed links</span>
          <button onClick={cleanup} className="inline-flex items-center gap-1 underline">
            <Trash2 className="h-3.5 w-3.5" /> {cleanupMsg ?? "Clean up orphaned photo uploads"}
          </button>
        </footer>
      </main>

      <ProfileDrawer person={open} states={stateMap} districts={districtMap} onClose={() => setOpen(null)} />
      {chatOpen && <ChatPanel onClose={() => setChatOpen(false)} states={stateMap} districts={districtMap} onOpen={setOpen} />}
    </div>
  );
}

function fillDays(rows: CountRow[]): { day: string; n: number }[] {
  const map = new Map(rows.map((r) => [r.key, Number(r.n)]));
  const out: { day: string; n: number }[] = [];
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });
  const first = rows.length ? rows[0]!.key : fmt.format(new Date());
  const start = Math.min(new Date(first).getTime(), Date.now() - 13 * 86400_000);
  for (let t = start; t <= Date.now(); t += 86400_000) {
    const day = fmt.format(new Date(t));
    if (!out.length || out[out.length - 1]!.day !== day) out.push({ day, n: map.get(day) ?? 0 });
  }
  return out;
}
