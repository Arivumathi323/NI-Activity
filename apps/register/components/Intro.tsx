"use client";

import { useLang } from "@/lib/lang";

export function Intro() {
  const { t } = useLang();
  return (
    <div className="mb-6">
      <p className="text-xs font-semibold uppercase tracking-widest text-gold">{t("org.place")}</p>
      <h1 className="mt-1 text-2xl font-bold text-herb-900 sm:text-3xl">{t("intro.title")}</h1>
      <p className="mt-2 text-herb-800">{t("intro.body")}</p>
    </div>
  );
}

export function Unavailable() {
  const { t } = useLang();
  return (
    <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-800">
      {t("err.server")}
    </div>
  );
}
