import { GENDER_LABELS, QUALIFICATION_LABELS, SERVICE_LABELS, TITLE_LABELS, DEMO_PHOTO_PATH } from "@nis-activity/shared";
import type { DistrictRow, Person, StateRow } from "./types";

/** Escapes a CSV cell and neutralises spreadsheet formula injection (=, +, -, @, tab, CR). */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function peopleCsv(rows: Person[], states: Map<number, StateRow>, districts: Map<number, DistrictRow>): string {
  const header = [
    "reg_code", "register_number", "title", "full_name", "gender", "age", "qualification", "phone", "work_email",
    "service", "service_other", "state", "district", "taluk_village", "has_photo", "registered_at", "is_demo",
  ];
  const lines = rows.map((p) =>
    [
      p.reg_code, p.register_number, TITLE_LABELS[p.title], p.full_name, GENDER_LABELS[p.gender], p.age,
      QUALIFICATION_LABELS[p.qualification], p.phone, p.work_email, SERVICE_LABELS[p.service_type], p.service_other,
      states.get(p.state_id)?.name, districts.get(p.district_id)?.name, p.taluk_village,
      p.photo_path && p.photo_path !== DEMO_PHOTO_PATH ? "yes" : "no", p.created_at, p.is_demo ? "yes" : "no",
    ].map(csvCell).join(","),
  );
  return [header.join(","), ...lines].join("\r\n");
}

export function downloadCsv(name: string, csv: string) {
  // BOM so Excel opens Tamil text correctly
  const blob = new Blob(["﻿", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
