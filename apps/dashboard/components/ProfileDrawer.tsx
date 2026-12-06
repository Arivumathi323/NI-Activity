"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import { GENDER_LABELS, QUALIFICATION_LABELS, SERVICE_LABELS, TITLE_LABELS, DEMO_PHOTO_PATH } from "@nis-activity/shared";
import type { DistrictRow, Person, StateRow } from "@/lib/types";
import { PersonPhoto, Sensitive } from "./ui";

export function ProfileDrawer({
  person,
  states,
  districts,
  onClose,
}: {
  person: Person | null;
  states: Map<number, StateRow>;
  districts: Map<number, DistrictRow>;
  onClose: () => void;
}) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  if (!person) return null;
  const p = person;
  const rows: [string, React.ReactNode][] = [
    ["1. Register number", <Sensitive key="r" kind="regno" value={p.register_number} />],
    ["2. Name", p.full_name],
    ["3. Age", `${p.age} (recorded ${p.created_at.slice(0, 10)})`],
    ["4. Phone", <Sensitive key="p" kind="phone" value={p.phone} />],
    ["5. Title / Gender", `${TITLE_LABELS[p.title]} · ${GENDER_LABELS[p.gender]}`],
    ["6. Qualification", QUALIFICATION_LABELS[p.qualification]],
    ["7. Working mail", <Sensitive key="e" kind="email" value={p.work_email} />],
    ["8. Service", p.service_type === "others" ? `Others: ${p.service_other}` : SERVICE_LABELS[p.service_type]],
    ["9. Address", `${p.taluk_village}, ${districts.get(p.district_id)?.name ?? ""}, ${states.get(p.state_id)?.name ?? ""}`],
    ["10. Photo", p.photo_path === DEMO_PHOTO_PATH ? "Demo row (no photo)" : "On file (private)"],
    ["Confirmation ID", p.reg_code],
  ];
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Profile">
      <button className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} aria-label="Close" />
      <aside className="relative h-full w-full max-w-md overflow-y-auto bg-white p-6 shadow-2xl dark:bg-ink-900">
        <button onClick={onClose} className="absolute right-4 top-4 rounded-full p-2 hover:bg-slate-100 dark:hover:bg-ink-800" aria-label="Close">
          <X className="h-5 w-5" />
        </button>
        <div className="flex flex-col items-center text-center">
          <PersonPhoto path={p.photo_path} name={p.full_name} size={220} className="rounded-2xl! ring-4 ring-gold/40" />
          <h2 className="mt-4 text-xl font-bold">
            {TITLE_LABELS[p.title]}. {p.full_name}
          </h2>
          <p className="text-sm text-slate-500">{QUALIFICATION_LABELS[p.qualification]}</p>
          {p.is_demo && <span className="mt-2 rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-semibold text-amber-600 dark:text-amber-300">Demo data</span>}
        </div>
        <dl className="mt-6 divide-y divide-slate-200 dark:divide-ink-700">
          {rows.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[9rem_1fr] gap-3 py-2.5 text-sm">
              <dt className="text-slate-500">{k}</dt>
              <dd className="break-words font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      </aside>
    </div>
  );
}
