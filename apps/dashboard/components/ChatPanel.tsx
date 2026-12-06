"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Bot, Download, Loader2, Send, Wrench, X } from "lucide-react";
import { QUALIFICATION_SHORT, TITLE_LABELS } from "@nis-activity/shared";
import { audit } from "@/lib/supabase/client";
import { downloadCsv, peopleCsv } from "@/lib/csv";
import type { DistrictRow, Person, StateRow } from "@/lib/types";
import { PersonPhoto, Sensitive } from "./ui";

type Table = { title: string; matched: number; rows: Person[] };
type Msg = { role: "user" | "assistant"; text: string; tools: string[]; tables: Table[]; error?: string; pending?: boolean };

const CHIPS = [
  "Total registrations",
  "Top 5 districts",
  "List people in Chennai",
  "PG students in Madurai",
  "Today's sign-ups",
  "மதுரையில் எத்தனை PG மாணவர்கள்?",
];

// Conversation lives in component state only; nothing is stored.
export function ChatPanel({
  onClose,
  states,
  districts,
  onOpen,
}: {
  onClose: () => void;
  states: Map<number, StateRow>;
  districts: Map<number, DistrictRow>;
  onOpen: (p: Person) => void;
}) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  // Braces matter: scroll methods return a Promise in newer browsers, and an effect must
  // return nothing or a cleanup function.
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs]);

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    setInput("");
    setBusy(true);
    const history = [...msgs, { role: "user" as const, text: q, tools: [], tables: [] }];
    setMsgs([...history, { role: "assistant", text: "", tools: [], tables: [], pending: true }]);
    const update = (fn: (m: Msg) => Msg) => setMsgs((cur) => [...cur.slice(0, -1), fn(cur[cur.length - 1]!)]);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: history
            .filter((m) => m.text.trim())
            .slice(-12)
            .map((m) => ({ role: m.role, content: m.text.slice(0, 2000) })),
        }),
      });
      if (res.status === 401) {
        window.location.replace("/login?r=timeout");
        return;
      }
      if (!res.ok || !res.body) {
        const j = (await res.json().catch(() => null)) as { error?: string } | null;
        update((m) => ({ ...m, pending: false, error: j?.error ?? "Request failed" }));
        return;
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line) as { type: string; delta?: string; name?: string; message?: string } & Partial<Table>;
          if (ev.type === "text") update((m) => ({ ...m, text: m.text + (ev.delta ?? "") }));
          else if (ev.type === "tool") update((m) => ({ ...m, tools: m.tools.includes(ev.name!) ? m.tools : [...m.tools, ev.name!] }));
          else if (ev.type === "table") update((m) => ({ ...m, tables: [...m.tables, { title: ev.title!, matched: ev.matched!, rows: ev.rows! }] }));
          else if (ev.type === "error") update((m) => ({ ...m, error: ev.message }));
        }
      }
      update((m) => ({ ...m, pending: false }));
    } catch {
      update((m) => ({ ...m, pending: false, error: "Connection lost" }));
    } finally {
      setBusy(false);
    }
  }

  function exportTable(t: Table) {
    downloadCsv(`nis-ai-${new Date().toISOString().slice(0, 10)}.csv`, peopleCsv(t.rows, states, districts));
    void audit("export.csv", { kind: "ai_table", title: t.title, row_count: t.rows.length });
  }

  return (
    <aside className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[460px] flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-ink-700 dark:bg-ink-900">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-ink-700">
        <p className="flex items-center gap-2 font-semibold">
          <Bot className="h-5 w-5 text-herb-500" /> Ask the data
        </p>
        <button onClick={onClose} className="rounded-full p-1.5 hover:bg-slate-100 dark:hover:bg-ink-800" aria-label="Close chat">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {msgs.length === 0 && (
          <div className="space-y-3">
            <p className="text-sm text-slate-500">Ask in English or Tamil. Names and contact details are never sent to the AI; lists appear as tables here.</p>
            <div className="flex flex-wrap gap-2">
              {CHIPS.map((c) => (
                <button key={c} onClick={() => ask(c)} className="rounded-full border border-herb-500/40 px-3 py-1.5 text-sm hover:bg-herb-500/10">
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="ml-10 rounded-2xl rounded-br-sm bg-herb-600 px-3.5 py-2 text-sm text-white">
              {m.text}
            </div>
          ) : (
            <div key={i} className="mr-4 space-y-2">
              <div className="rounded-2xl rounded-bl-sm bg-slate-100 px-3.5 py-2 text-sm whitespace-pre-wrap dark:bg-ink-800">
                {m.text || (m.pending ? <Loader2 className="h-4 w-4 animate-spin" /> : m.error ? null : "…")}
                {m.error && <span className="block text-red-500">{m.error}</span>}
              </div>
              {m.tools.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {m.tools.map((t) => (
                    <span key={t} className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-500 dark:bg-ink-800">
                      <Wrench className="h-3 w-3" /> used: {t}
                    </span>
                  ))}
                </div>
              )}
              {m.tables.map((t, j) => (
                <div key={j} className="overflow-hidden rounded-xl border border-slate-200 dark:border-ink-700">
                  <div className="flex items-center justify-between bg-slate-50 px-3 py-2 dark:bg-ink-850">
                    <p className="text-xs font-semibold">
                      {t.title} · {t.matched.toLocaleString("en-IN")} matched{t.rows.length < t.matched ? ` (showing ${t.rows.length})` : ""}
                    </p>
                    <button onClick={() => exportTable(t)} className="inline-flex items-center gap-1 text-xs font-medium text-herb-600 dark:text-herb-300">
                      <Download className="h-3.5 w-3.5" /> CSV
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    <table className="w-full text-xs">
                      <tbody>
                        {t.rows.map((p) => (
                          <tr key={p.id} onClick={() => onOpen(p)} className="cursor-pointer border-t border-slate-100 hover:bg-slate-50 dark:border-ink-700 dark:hover:bg-ink-800">
                            <td className="py-1.5 pl-2">
                              <PersonPhoto path={p.photo_path} name={p.full_name} size={28} />
                            </td>
                            <td className="px-2 py-1.5">
                              <span className="block font-medium">{TITLE_LABELS[p.title]}. {p.full_name}</span>
                              <span className="font-mono text-[10px] text-slate-500"><Sensitive kind="phone" value={p.phone} /></span>
                            </td>
                            <td className="px-2 py-1.5">{QUALIFICATION_SHORT[p.qualification]}</td>
                            <td className="px-2 py-1.5 text-slate-500">{districts.get(p.district_id)?.name}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          ),
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void ask(input);
        }}
        className="flex gap-2 border-t border-slate-200 p-3 dark:border-ink-700"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={2000}
          placeholder="e.g. How many MD(S) doctors in central govt service?"
          className="h-11 flex-1 rounded-xl border border-slate-200 bg-transparent px-3 text-sm outline-none focus:border-herb-400 dark:border-ink-700"
        />
        <button disabled={busy || !input.trim()} className="grid h-11 w-11 place-items-center rounded-xl bg-herb-500 text-white disabled:opacity-50" aria-label="Send">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </button>
      </form>
    </aside>
  );
}
