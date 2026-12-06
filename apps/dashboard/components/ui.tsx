"use client";

import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { DEMO_PHOTO_PATH, maskEmail, maskPhone, maskRegisterNumber } from "@nis-activity/shared";

// ---------------------------------------------------------------- presentation mode
const PresentCtx = createContext<{ present: boolean; setPresent: (v: boolean) => void }>({ present: true, setPresent: () => {} });

/** Presentation mode is ON at every page load (never persisted), so a projector is safe by default. */
export function PresentationProvider({ children }: { children: ReactNode }) {
  const [present, setPresent] = useState(true);
  return <PresentCtx.Provider value={{ present, setPresent }}>{children}</PresentCtx.Provider>;
}
export const usePresentation = () => useContext(PresentCtx);

export function Sensitive({ kind, value }: { kind: "phone" | "email" | "regno"; value: string }) {
  const { present } = usePresentation();
  if (!present) return <>{value}</>;
  const masked = kind === "phone" ? maskPhone(value) : kind === "email" ? maskEmail(value) : maskRegisterNumber(value);
  return <span title="Hidden in presentation mode">{masked}</span>;
}

// ---------------------------------------------------------------- signed photo URLs (5 min)
type Entry = { url: string; exp: number };
const cache = new Map<string, Entry>();
const queue = new Set<string>();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;
let version = 0;

function notify() {
  version++;
  listeners.forEach((l) => l());
}

async function flush() {
  timer = null;
  const paths = Array.from(queue).slice(0, 200);
  paths.forEach((p) => queue.delete(p));
  if (!paths.length) return;
  try {
    const res = await fetch("/api/photos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paths }) });
    if (res.ok) {
      const { urls } = (await res.json()) as { urls: Record<string, string> };
      const exp = Date.now() + 270_000; // refresh a little before the 300 s expiry
      for (const [p, url] of Object.entries(urls)) cache.set(p, { url, exp });
      notify();
    }
  } catch {
    /* keep initials */
  }
  if (queue.size) timer = setTimeout(flush, 30);
}

function request(path: string) {
  const hit = cache.get(path);
  if (hit && hit.exp > Date.now()) return;
  queue.add(path);
  if (!timer) timer = setTimeout(flush, 30);
}

export function usePhotoUrl(path: string | null | undefined): string | null {
  const real = !!path && path !== DEMO_PHOTO_PATH && path.startsWith("pending/");
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
    () => 0,
  );
  useEffect(() => {
    if (!real) return;
    request(path!);
    const id = setInterval(() => request(path!), 60_000);
    return () => clearInterval(id);
  }, [path, real]);
  if (!real) return null;
  const hit = cache.get(path!);
  return hit && hit.exp > Date.now() ? hit.url : null;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

const AVATAR_BG = ["bg-herb-600", "bg-amber-700", "bg-teal-700", "bg-emerald-800", "bg-stone-600"];

export function PersonPhoto({ path, name, size = 40, className = "" }: { path: string; name: string; size?: number; className?: string }) {
  const url = usePhotoUrl(path);
  const { present } = usePresentation();
  const [revealed, setRevealed] = useState(false);
  const bg = AVATAR_BG[name.length % AVATAR_BG.length];
  return (
    <span
      className={`relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full ${bg} font-semibold text-white ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          referrerPolicy="no-referrer"
          onClick={(e) => {
            e.stopPropagation();
            setRevealed((v) => !v);
          }}
          data-revealed={revealed}
          className={`h-full w-full object-cover ${present ? "blur-sensitive" : ""}`}
        />
      ) : (
        initials(name)
      )}
    </span>
  );
}

// ---------------------------------------------------------------- animated numbers
export function AnimatedNumber({ value, className }: { value: number; className?: string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    const dur = Math.min(1200, 300 + Math.abs(value - a) * 2);
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / dur);
      const eased = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(a + (value - a) * eased));
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span className={`tabular-nums ${className ?? ""}`}>{shown.toLocaleString("en-IN")}</span>;
}

export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-slate-200 dark:bg-ink-700 ${className}`} />;
}
