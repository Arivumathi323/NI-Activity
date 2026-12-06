"use client";

import { useEffect, useState } from "react";
import { QUALIFICATION_SHORT, TITLE_LABELS } from "@nis-activity/shared";
import type { DistrictRow, Person } from "@/lib/types";
import { PersonPhoto, timeAgo } from "./ui";

export type FeedItem = Person & { _new?: boolean };

export function LiveFeed({ items, districts, onOpen }: { items: FeedItem[]; districts: Map<number, DistrictRow>; onOpen: (p: Person) => void }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="card flex h-full flex-col">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold">Live registrations</h2>
        <span className="inline-flex items-center gap-2 rounded-full bg-herb-500/15 px-2.5 py-1 text-xs font-semibold text-herb-600 dark:text-herb-300">
          <span className="live-dot h-2 w-2 rounded-full bg-herb-400" /> LIVE
        </span>
      </div>
      {items.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-500">No registrations yet. New sign-ups appear here instantly.</p>
      ) : (
        <ul className="-mx-2 flex-1 space-y-1 overflow-hidden">
          {items.map((p) => (
            <li key={p.id} className={p._new ? "feed-new rounded-xl" : "rounded-xl"}>
              <button onClick={() => onOpen(p)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-slate-100 dark:hover:bg-ink-800">
                <PersonPhoto path={p.photo_path} name={p.full_name} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">
                    {TITLE_LABELS[p.title]}. {p.full_name}
                  </span>
                  <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                    {QUALIFICATION_SHORT[p.qualification]} · {districts.get(p.district_id)?.name ?? "—"}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-slate-500">{timeAgo(p.created_at)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
