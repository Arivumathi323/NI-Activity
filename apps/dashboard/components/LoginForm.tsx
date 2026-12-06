"use client";

import { useEffect, useState, type FormEvent } from "react";
import { KeyRound, Loader2, LockKeyhole, ShieldAlert, ShieldCheck } from "lucide-react";
import { audit, supabaseBrowser } from "@/lib/supabase/client";

type Stage = "password" | "enroll" | "verify" | "denied";

const REASONS: Record<string, string> = {
  timeout: "You were signed out after 30 minutes of inactivity.",
  mfa: "Two-factor verification is required.",
  denied: "Access denied.",
};

export function LoginForm({ reason }: { reason: string | null }) {
  const supabase = supabaseBrowser();
  const [stage, setStage] = useState<Stage>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(reason ? REASONS[reason] ?? null : null);

  // Resume at the TOTP step if a password session already exists.
  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session) await afterPassword();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function afterPassword() {
    const { data: isOwner } = await supabase.rpc("owner_status");
    if (isOwner !== true) {
      await supabase.auth.signOut();
      setStage("denied");
      return;
    }
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.currentLevel === "aal2") return finish();

    const { data: factors, error: fErr } = await supabase.auth.mfa.listFactors();
    if (fErr) throw fErr;
    const verified = factors.totp.find((f) => f.status === "verified");
    if (verified) {
      setFactorId(verified.id);
      setStage("verify");
      return;
    }
    // First login: enrol TOTP. Remove half-finished enrolments first.
    for (const f of factors.all.filter((x) => x.status === "unverified")) await supabase.auth.mfa.unenroll({ factorId: f.id });
    const { data: enrolled, error: eErr } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `NIS dashboard ${Date.now()}` });
    if (eErr) throw eErr;
    setFactorId(enrolled.id);
    setQr(enrolled.totp.qr_code);
    setSecret(enrolled.totp.secret);
    setStage("enroll");
  }

  async function finish() {
    await audit("dashboard.login", { method: "password+totp" });
    window.location.replace("/");
  }

  async function onPassword(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { error: sErr } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (sErr) {
        setError("Email or password is incorrect.");
        return;
      }
      setPassword("");
      await afterPassword();
    } catch {
      setError("Sign-in failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function onCode(e: FormEvent) {
    e.preventDefault();
    if (!factorId) return;
    setBusy(true);
    setError(null);
    try {
      const { error: vErr } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.replace(/\s/g, "") });
      if (vErr) {
        setError("That code is not valid. Check the time on your phone and try again.");
        return;
      }
      await finish();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="w-full max-w-sm rounded-3xl border border-ink-700 bg-ink-900/90 p-7 text-slate-100 shadow-2xl">
      <div className="mb-6 flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="" className="h-12 w-12 rounded-full bg-white p-0.5" />
        <div>
          <p className="font-bold">NIS Activity</p>
          <p className="text-xs text-gold-light">Founder dashboard · restricted</p>
        </div>
      </div>

      {error && (
        <p role="alert" className="mb-4 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      )}

      {stage === "password" && (
        <form onSubmit={onPassword} className="space-y-4">
          <label className="block text-sm">
            Email
            <input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-ink-700 bg-ink-950 px-3 outline-none focus:border-herb-400" />
          </label>
          <label className="block text-sm">
            Password
            <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-ink-700 bg-ink-950 px-3 outline-none focus:border-herb-400" />
          </label>
          <button disabled={busy} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-herb-500 font-semibold text-white hover:bg-herb-400 disabled:opacity-60">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LockKeyhole className="h-4 w-4" />} Sign in
          </button>
        </form>
      )}

      {(stage === "enroll" || stage === "verify") && (
        <form onSubmit={onCode} className="space-y-4">
          {stage === "enroll" ? (
            <div className="space-y-3 text-sm">
              <p className="flex items-center gap-2 font-semibold text-gold-light">
                <ShieldCheck className="h-4 w-4" /> Set up two-factor authentication
              </p>
              <p className="text-slate-300">Scan this with Google Authenticator, Microsoft Authenticator or similar, then enter the 6-digit code.</p>
              {qr && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qr} alt="TOTP QR code" className="mx-auto h-44 w-44 rounded-xl bg-white p-2" />
              )}
              {secret && <p className="break-all text-center font-mono text-xs text-slate-400">{secret}</p>}
            </div>
          ) : (
            <p className="flex items-center gap-2 text-sm text-slate-300">
              <KeyRound className="h-4 w-4 text-gold-light" /> Enter the 6-digit code from your authenticator app.
            </p>
          )}
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            required
            pattern="[0-9 ]{6,7}"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="h-12 w-full rounded-xl border border-ink-700 bg-ink-950 text-center font-mono text-2xl tracking-[0.4em] outline-none focus:border-herb-400"
          />
          <button disabled={busy} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-herb-500 font-semibold text-white hover:bg-herb-400 disabled:opacity-60">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Verify
          </button>
        </form>
      )}

      {stage === "denied" && (
        <div className="space-y-4 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-red-400" />
          <p className="text-lg font-semibold">Access denied</p>
          <p className="text-sm text-slate-400">This account is not authorised for the dashboard. You have been signed out.</p>
          <button onClick={() => setStage("password")} className="text-sm text-herb-300 underline">
            Back to sign in
          </button>
        </div>
      )}
    </div>
  );
}
