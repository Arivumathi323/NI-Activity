"use client";

import { useState, type ReactNode } from "react";
import { Languages } from "lucide-react";
import { useLang } from "@/lib/lang";

export function Shell({ children }: { children: ReactNode }) {
  const { t, lang, setLang } = useLang();
  const [logoOk, setLogoOk] = useState(true);
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b-4 border-gold bg-herb-800 text-white">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-3">
          {logoOk && (
            // Official NIS logo supplied by the institute (public/logo.png). Never redrawn.
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/logo.png" alt="" width={52} height={52} className="h-13 w-13 shrink-0 rounded-full bg-white p-0.5" onError={() => setLogoOk(false)} />
          )}
          <a href="/" className="min-w-0 flex-1">
            <span className="block text-[15px] font-bold leading-snug sm:text-lg">{t("org.name")}</span>
            <span className="block text-xs text-gold-light">{t("app.name")}</span>
          </a>
          <button
            type="button"
            onClick={() => setLang(lang === "en" ? "ta" : "en")}
            aria-label={t("lang.label")}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-3 text-sm font-semibold"
          >
            <Languages className="h-4 w-4" aria-hidden />
            {t("lang.switch")}
          </button>
        </div>
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-6">{children}</main>
      <footer className="border-t border-ivory-dark bg-ivory-dark/60">
        <div className="mx-auto flex max-w-xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-sm text-herb-800">
          <a href="/privacy" className="font-medium underline">
            {t("footer.privacy")}
          </a>
          <span>{t("footer.built")}</span>
        </div>
      </footer>
    </div>
  );
}
