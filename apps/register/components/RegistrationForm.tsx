"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import {
  Award,
  BookOpenCheck,
  Check,
  ChevronLeft,
  CircleCheckBig,
  FlaskConical,
  GraduationCap,
  HeartHandshake,
  Loader2,
  Pencil,
  Share2,
  Stethoscope,
} from "lucide-react";
import {
  CONSENT_VERSION,
  GENDERS,
  MAX_AGE,
  MIN_AGE,
  TAMIL_NADU_STATE_ID,
  TITLES,
  needsService,
  registrationSchema,
  type Qualification,
  type SubmitResult,
} from "@nis-activity/shared";
import { useLang } from "@/lib/lang";
import { PhotoPicker, type Photo } from "./PhotoPicker";
import { SearchSelect, optionLabel, type Option } from "./SearchSelect";
import { Turnstile, type TurnstileHandle } from "./Turnstile";

type District = Option & { state_id: number };
export type Places = { states: Option[]; districts: District[] };

type Form = {
  qualification: Qualification | "";
  register_number: string;
  title: string;
  gender: string;
  full_name: string;
  age: string;
  phone: string;
  work_email: string;
  service_type: string;
  service_other: string;
  state_id: number | null;
  district_id: number | null;
  taluk_village: string;
  consent: boolean;
};

const EMPTY: Form = {
  qualification: "",
  register_number: "",
  title: "",
  gender: "",
  full_name: "",
  age: "",
  phone: "",
  work_email: "",
  service_type: "",
  service_other: "",
  state_id: TAMIL_NADU_STATE_ID,
  district_id: null,
  taluk_village: "",
  consent: false,
};

const QUAL_CARDS: { q: Qualification; icon: typeof GraduationCap }[] = [
  { q: "ug_student", icon: GraduationCap },
  { q: "pg_student", icon: BookOpenCheck },
  { q: "doctor_bsms", icon: Stethoscope },
  { q: "md_siddha", icon: Award },
  { q: "phd", icon: FlaskConical },
  { q: "volunteer", icon: HeartHandshake },
];

const STEP_FIELDS: Record<number, string[]> = {
  1: ["qualification"],
  2: ["register_number", "title", "gender", "full_name", "age", "phone", "work_email", "service_type", "service_other"],
  3: ["state_id", "district_id", "taluk_village"],
  4: ["photo", "consent_given"],
};

function toPayload(f: Form) {
  const service = f.qualification && needsService(f.qualification) ? f.service_type : "not_applicable";
  return {
    qualification: f.qualification,
    register_number: f.register_number,
    title: f.title,
    gender: f.gender,
    full_name: f.full_name,
    age: f.age === "" ? undefined : f.age,
    phone: f.phone,
    work_email: f.work_email,
    service_type: service,
    service_other: service === "others" ? f.service_other : null,
    state_id: f.state_id ?? 0,
    district_id: f.district_id ?? 0,
    taluk_village: f.taluk_village,
    consent_given: f.consent,
    consent_version: CONSENT_VERSION,
  };
}

function validate(f: Form, photo: Photo | null): Record<string, string> {
  const errors: Record<string, string> = {};
  const r = registrationSchema.safeParse(toPayload(f));
  if (!r.success) {
    for (const i of r.error.issues) {
      const k = String(i.path[0] ?? "_form");
      if (!errors[k]) errors[k] = i.message.startsWith("err.") ? i.message : "err.invalid";
    }
  }
  if (f.qualification && needsService(f.qualification)) {
    if (!["state_govt", "central_govt", "others"].includes(f.service_type)) errors.service_type ??= "err.service";
    else if (f.service_type === "others" && (f.service_other.trim().length < 3 || f.service_other.trim().length > 100)) {
      errors.service_other ??= "err.service_other";
    }
  }
  if (!photo) errors.photo = "err.photo_missing";
  return errors;
}

export function RegistrationForm({ places }: { places: Places }) {
  const { t, lang } = useLang();
  const [step, setStep] = useState(1); // 1-4 form, 5 review
  const [form, setForm] = useState<Form>(EMPTY);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [regCode, setRegCode] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileHandle>(null);
  const topRef = useRef<HTMLDivElement>(null);

  const states = useMemo(() => {
    const tn = places.states.filter((s) => s.id === TAMIL_NADU_STATE_ID);
    return [...tn, ...places.states.filter((s) => s.id !== TAMIL_NADU_STATE_ID)];
  }, [places.states]);
  const districts = useMemo(() => places.districts.filter((d) => d.state_id === form.state_id), [places.districts, form.state_id]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => {
      if (!e[k as string]) return e;
      const { [k as string]: _, ...rest } = e;
      return rest;
    });
  };

  const scrollTop = () => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  function go(next: number) {
    setFormError(null);
    if (next > step && step <= 4) {
      const all = validate(form, photo);
      const stepErrors = Object.fromEntries(Object.entries(all).filter(([k]) => STEP_FIELDS[step]?.includes(k)));
      if (Object.keys(stepErrors).length) {
        setErrors(stepErrors);
        setFormError("err.fix");
        return;
      }
    }
    setErrors({});
    setStep(next);
    scrollTop();
  }

  async function submit() {
    setFormError(null);
    const all = validate(form, photo);
    if (Object.keys(all).length) {
      setErrors(all);
      const firstStep = [1, 2, 3, 4].find((s) => Object.keys(all).some((k) => STEP_FIELDS[s]?.includes(k))) ?? 1;
      setStep(firstStep);
      setFormError("err.fix");
      scrollTop();
      return;
    }
    if (!token) {
      setFormError("err.captcha");
      return;
    }
    setSubmitting(true);
    try {
      const body = new FormData();
      body.set("data", JSON.stringify(toPayload(form)));
      body.set("photo", photo!.blob, "photo.jpg");
      body.set("turnstile", token);
      const res = await fetch("/api/register", { method: "POST", body });
      const result = (await res.json().catch(() => ({ ok: false, code: "SERVER" }))) as SubmitResult;
      if (result.ok) {
        setRegCode(result.reg_code);
        if (photo) URL.revokeObjectURL(photo.url);
        setPhoto(null);
        scrollTop();
        return;
      }
      turnstileRef.current?.reset(); // tokens are single-use
      switch (result.code) {
        case "ALREADY_REGISTERED": {
          const key = result.field === "email" ? "work_email" : result.field;
          setErrors({ [key]: `err.dup.${result.field}` });
          setFormError(`err.dup.${result.field}`);
          setStep(2);
          scrollTop();
          break;
        }
        case "VALIDATION": {
          setErrors(result.fields);
          const s = [1, 2, 3, 4].find((n) => Object.keys(result.fields).some((k) => STEP_FIELDS[n]?.includes(k)));
          if (s) setStep(s);
          setFormError("err.fix");
          scrollTop();
          break;
        }
        case "PHOTO":
          setPhoto(null);
          setErrors({ photo: "err.photo" });
          setStep(4);
          scrollTop();
          break;
        case "RATE_LIMITED":
          setFormError("err.rate");
          break;
        case "CAPTCHA":
          setFormError("err.captcha");
          break;
        default:
          setFormError("err.server");
      }
    } catch {
      turnstileRef.current?.reset();
      setFormError("err.network");
    } finally {
      setSubmitting(false);
    }
  }

  if (regCode) return <Success code={regCode} onAgain={() => { setRegCode(null); setForm(EMPTY); setStep(1); setToken(null); }} />;

  const regLabel =
    form.qualification === "ug_student" || form.qualification === "pg_student"
      ? t("f.register_number.student")
      : form.qualification === "volunteer"
        ? t("f.register_number.volunteer")
        : t("f.register_number.doctor");
  const stateName = states.find((s) => s.id === form.state_id);
  const districtName = districts.find((d) => d.id === form.district_id);

  return (
    <div ref={topRef} className="scroll-mt-4">
      {step <= 4 ? <Progress step={step} /> : null}

      {formError && (
        <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          {t(formError)}
        </div>
      )}

      <div className="rounded-3xl border border-ivory-dark bg-white/80 p-5 shadow-sm sm:p-7">
        {step === 1 && (
          <section aria-labelledby="s1">
            <h2 id="s1" className="text-xl font-bold text-herb-900">{t("q.title")}</h2>
            <p className="mt-1 text-sm text-herb-800/80">{t("q.help")}</p>
            <div className="mt-5 grid grid-cols-2 gap-3" role="radiogroup" aria-labelledby="s1">
              {QUAL_CARDS.map(({ q, icon: Icon }) => {
                const active = form.qualification === q;
                return (
                  <button
                    key={q}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => set("qualification", q)}
                    className={`relative flex min-h-28 flex-col items-start justify-between rounded-2xl border-2 p-4 text-left transition ${
                      active ? "border-herb-600 bg-herb-50 shadow-sm" : "border-ivory-dark bg-white hover:border-herb-200"
                    }`}
                  >
                    <Icon className={`h-7 w-7 ${active ? "text-herb-700" : "text-gold"}`} aria-hidden />
                    <span className="w-full min-w-0 break-words">
                      <span className="block text-[15px] font-semibold leading-tight text-herb-900">{t(`q.${q}`)}</span>
                      <span className="block text-xs text-herb-800/70">{t(`q.${q}.sub`)}</span>
                    </span>
                    {active && (
                      <span className="absolute right-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-herb-600 text-white">
                        <Check className="h-4 w-4" aria-hidden />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <FieldError k="qualification" errors={errors} />
          </section>
        )}

        {step === 2 && (
          <section aria-labelledby="s2" className="space-y-5">
            <h2 id="s2" className="text-xl font-bold text-herb-900">{t("step.personal")}</h2>
            <TextField
              id="register_number"
              label={regLabel}
              help={t("f.register_number.help")}
              value={form.register_number}
              onChange={(v) => set("register_number", v.toUpperCase())}
              errors={errors}
              autoCapitalize="characters"
              autoComplete="off"
              maxLength={30}
            />
            <Chips label={t("f.title")} name="title" value={form.title} options={TITLES.map((v) => [v, t(`t.${v}`)])} onChange={(v) => set("title", v)} errors={errors} />
            <Chips label={t("f.gender")} name="gender" value={form.gender} options={GENDERS.map((v) => [v, t(`g.${v}`)])} onChange={(v) => set("gender", v)} errors={errors} />
            <TextField id="full_name" label={t("f.full_name")} help={t("f.full_name.help")} value={form.full_name} onChange={(v) => set("full_name", v)} errors={errors} autoComplete="name" maxLength={100} />
            <TextField
              id="age"
              label={t("f.age")}
              value={form.age}
              onChange={(v) => set("age", v.replace(/\D/g, "").slice(0, 2))}
              errors={errors}
              inputMode="numeric"
              autoComplete="off"
              className="max-w-32"
              min={MIN_AGE}
              max={MAX_AGE}
            />
            <div>
              <label htmlFor="phone" className="mb-1.5 block font-medium text-herb-900">{t("f.phone")}</label>
              <div className={`flex h-13 overflow-hidden rounded-xl border bg-white ${errors.phone ? "border-red-600" : "border-herb-200"} focus-within:border-herb-500`}>
                <span className="grid place-items-center border-r border-herb-100 bg-herb-50 px-3 font-semibold text-herb-800">+91</span>
                <input
                  id="phone"
                  value={form.phone}
                  onChange={(e) => set("phone", e.target.value.replace(/\D/g, "").slice(0, 10))}
                  inputMode="numeric"
                  autoComplete="tel-national"
                  aria-invalid={!!errors.phone}
                  aria-describedby="phone-help"
                  className="w-full px-3 text-base tracking-wider outline-none"
                />
              </div>
              <p id="phone-help" className="mt-1 text-xs text-herb-800/70">{t("f.phone.help")}</p>
              <FieldError k="phone" errors={errors} />
            </div>
            <TextField id="work_email" label={t("f.work_email")} value={form.work_email} onChange={(v) => set("work_email", v.trim())} errors={errors} type="email" inputMode="email" autoComplete="email" maxLength={254} />
            {form.qualification && needsService(form.qualification) && (
              <div>
                <Chips
                  label={t("f.service")}
                  name="service_type"
                  value={form.service_type}
                  options={(["state_govt", "central_govt", "others"] as const).map((v) => [v, t(`s.${v}`)])}
                  onChange={(v) => set("service_type", v)}
                  errors={errors}
                />
                {form.service_type === "others" && (
                  <div className="mt-3">
                    <TextField id="service_other" label={t("f.service_other")} value={form.service_other} onChange={(v) => set("service_other", v)} errors={errors} maxLength={100} />
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {step === 3 && (
          <section aria-labelledby="s3" className="space-y-5">
            <h2 id="s3" className="text-xl font-bold text-herb-900">{t("step.address")}</h2>
            <SearchSelect
              label={t("f.state")}
              options={states}
              value={form.state_id}
              onChange={(id) => {
                set("state_id", id);
                set("district_id", null);
              }}
              error={errors.state_id}
            />
            <SearchSelect label={t("f.district")} options={districts} value={form.district_id} onChange={(id) => set("district_id", id)} error={errors.district_id} disabled={!form.state_id} />
            <TextField id="taluk_village" label={t("f.taluk_village")} help={t("f.taluk_village.help")} value={form.taluk_village} onChange={(v) => set("taluk_village", v)} errors={errors} maxLength={80} autoComplete="address-level3" />
          </section>
        )}

        {step === 4 && (
          <section aria-labelledby="s4" className="space-y-6">
            <h2 id="s4" className="text-xl font-bold text-herb-900">{t("step.photo")}</h2>
            <PhotoPicker
              value={photo}
              onChange={(p) => {
                setPhoto(p);
                setErrors((e) => ({ ...e, photo: "" }));
              }}
              error={errors.photo || undefined}
            />
            <div>
              <label className={`flex gap-3 rounded-2xl border p-4 ${errors.consent_given ? "border-red-600" : "border-herb-200"} bg-herb-50/60`}>
                <input type="checkbox" checked={form.consent} onChange={(e) => set("consent", e.target.checked)} className="mt-1 h-6 w-6 shrink-0 accent-herb-700" />
                <span className="text-sm text-herb-900">
                  {t("consent.text")}{" "}
                  <a href="/privacy" target="_blank" rel="noopener" className="font-semibold text-herb-700 underline">
                    {t("consent.link")}
                  </a>
                </span>
              </label>
              <FieldError k="consent_given" errors={errors} />
            </div>
          </section>
        )}

        {step === 5 && (
          <section aria-labelledby="s5">
            <h2 id="s5" className="text-xl font-bold text-herb-900">{t("review.title")}</h2>
            <p className="mt-1 text-sm text-herb-800/80">{t("review.help")}</p>

            <ReviewBlock title={t("step.qualification")} onEdit={() => go(1)}>
              <Row k={t("q.title")} v={form.qualification ? `${t(`q.${form.qualification}`)} (${t(`q.${form.qualification}.sub`)})` : ""} />
            </ReviewBlock>
            <ReviewBlock title={t("step.personal")} onEdit={() => go(2)}>
              <Row k={regLabel} v={form.register_number} strong />
              <Row k={t("f.full_name")} v={`${form.title ? t(`t.${form.title}`) : ""} ${form.full_name}`} />
              <Row k={t("f.gender")} v={form.gender ? t(`g.${form.gender}`) : ""} />
              <Row k={t("f.age")} v={form.age} />
              <Row k={t("f.phone")} v={`+91 ${form.phone}`} strong />
              <Row k={t("f.work_email")} v={form.work_email} strong />
              {form.qualification && needsService(form.qualification) && (
                <Row k={t("f.service")} v={form.service_type === "others" ? `${t("s.others")}: ${form.service_other}` : form.service_type ? t(`s.${form.service_type}`) : ""} />
              )}
            </ReviewBlock>
            <ReviewBlock title={t("step.address")} onEdit={() => go(3)}>
              <Row k={t("f.state")} v={stateName ? optionLabel(stateName, lang) : ""} />
              <Row k={t("f.district")} v={districtName ? optionLabel(districtName, lang) : ""} />
              <Row k={t("f.taluk_village")} v={form.taluk_village} />
            </ReviewBlock>
            <ReviewBlock title={t("step.photo")} onEdit={() => go(4)}>
              {photo && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo.url} alt="" className="h-28 w-28 rounded-xl object-cover ring-2 ring-gold-light" />
              )}
            </ReviewBlock>

            <div className="mt-6">
              <p className="mb-2 text-sm font-medium text-herb-900">{t("review.captcha")}</p>
              <Turnstile ref={turnstileRef} lang={lang} onToken={setToken} />
            </div>
          </section>
        )}

        <div className="mt-8 flex gap-3">
          {step > 1 && (
            <button
              type="button"
              onClick={() => go(step - 1)}
              disabled={submitting}
              className="inline-flex h-13 items-center gap-1 rounded-xl border border-herb-200 px-4 font-medium text-herb-800"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden /> {t("btn.back")}
            </button>
          )}
          {step < 5 ? (
            <button type="button" onClick={() => go(step + 1)} className="h-13 flex-1 rounded-xl bg-herb-700 text-lg font-semibold text-white shadow-sm active:bg-herb-800">
              {step === 4 ? t("btn.review") : t("btn.next")}
            </button>
          ) : (
            <button
              type="button"
              onClick={submit}
              disabled={submitting || !token}
              className="inline-flex h-13 flex-1 items-center justify-center gap-2 rounded-xl bg-herb-700 text-lg font-semibold text-white shadow-sm disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
              {submitting ? t("btn.submitting") : t("btn.submit")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Progress({ step }: { step: number }) {
  const { t } = useLang();
  const labels = [t("step.qualification"), t("step.personal"), t("step.address"), t("step.photo")];
  return (
    <div className="mb-5" aria-label={t("step.counter", { n: step })}>
      <p className="mb-2 text-sm font-semibold text-herb-700">
        {t("step.counter", { n: step })} · {labels[step - 1]}
      </p>
      <div className="grid grid-cols-4 gap-2">
        {labels.map((l, i) => (
          <div key={l} className={`h-2 rounded-full ${i < step ? "bg-herb-600" : "bg-ivory-dark"}`} />
        ))}
      </div>
    </div>
  );
}

function FieldError({ k, errors }: { k: string; errors: Record<string, string> }) {
  const { t } = useLang();
  if (!errors[k]) return null;
  return (
    <p role="alert" id={`${k}-error`} className="mt-1.5 text-sm font-medium text-red-700">
      {t(errors[k]!)}
    </p>
  );
}

function TextField({
  id,
  label,
  help,
  value,
  onChange,
  errors,
  className,
  ...rest
}: {
  id: string;
  label: string;
  help?: string;
  value: string;
  onChange: (v: string) => void;
  errors: Record<string, string>;
  className?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "id">) {
  const err = errors[id];
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-medium text-herb-900">
        {label}
      </label>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={!!err}
        aria-describedby={help ? `${id}-help` : undefined}
        className={`h-13 w-full rounded-xl border bg-white px-4 text-base outline-none focus:border-herb-500 ${err ? "border-red-600" : "border-herb-200"} ${className ?? ""}`}
        {...rest}
      />
      {help && (
        <p id={`${id}-help`} className="mt-1 text-xs text-herb-800/70">
          {help}
        </p>
      )}
      <FieldError k={id} errors={errors} />
    </div>
  );
}

function Chips({
  label,
  name,
  value,
  options,
  onChange,
  errors,
}: {
  label: string;
  name: string;
  value: string;
  options: [string, string][];
  onChange: (v: string) => void;
  errors: Record<string, string>;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 font-medium text-herb-900">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([v, l]) => (
          <label
            key={v}
            className={`inline-flex min-h-12 cursor-pointer items-center rounded-xl border-2 px-4 font-medium transition has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-gold ${
              value === v ? "border-herb-600 bg-herb-50 text-herb-900" : "border-ivory-dark bg-white text-herb-800"
            }`}
          >
            <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} className="sr-only" />
            {l}
          </label>
        ))}
      </div>
      <FieldError k={name} errors={errors} />
    </fieldset>
  );
}

function ReviewBlock({ title, onEdit, children }: { title: string; onEdit: () => void; children: ReactNode }) {
  const { t } = useLang();
  return (
    <div className="mt-5 rounded-2xl border border-herb-100 bg-ivory/60 p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="font-semibold text-herb-800">{title}</h3>
        <button type="button" onClick={onEdit} className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-herb-700 underline">
          <Pencil className="h-3.5 w-3.5" aria-hidden /> {t("btn.edit")}
        </button>
      </div>
      <dl className="space-y-1.5">{children}</dl>
    </div>
  );
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 text-sm">
      <dt className="text-herb-800/70">{k}</dt>
      <dd className={`break-words ${strong ? "font-semibold text-herb-900" : "text-herb-900"}`}>{v}</dd>
    </div>
  );
}

function Success({ code, onAgain }: { code: string; onAgain: () => void }) {
  const { t } = useLang();
  const url = typeof window !== "undefined" ? window.location.origin : "";
  const share = `https://wa.me/?text=${encodeURIComponent(t("success.share.text", { url }))}`;
  return (
    <div className="rounded-3xl border border-ivory-dark bg-white p-6 text-center shadow-sm sm:p-8">
      <CircleCheckBig className="mx-auto h-16 w-16 text-herb-600" aria-hidden />
      <h2 className="mt-4 text-2xl font-bold text-herb-900">{t("success.title")}</h2>
      <p className="mt-1 text-herb-800">{t("success.body")}</p>
      <div className="mx-auto mt-6 max-w-xs rounded-2xl border-2 border-dashed border-gold bg-ivory p-4">
        <p className="text-sm text-herb-800/80">{t("success.code")}</p>
        <p className="mt-1 font-mono text-3xl font-bold tracking-wider text-herb-900">{code}</p>
        <p className="mt-1 text-xs text-herb-800/70">{t("success.code.help")}</p>
      </div>
      <p className="mx-auto mt-6 max-w-sm text-herb-900">{t("success.login")}</p>
      <a
        href={share}
        target="_blank"
        rel="noopener noreferrer"
        className="mx-auto mt-6 inline-flex h-13 w-full max-w-xs items-center justify-center gap-2 rounded-xl bg-[#1f8f4e] font-semibold text-white"
      >
        <Share2 className="h-5 w-5" aria-hidden /> {t("success.share")}
      </a>
      <button type="button" onClick={onAgain} className="mt-4 block w-full text-sm font-semibold text-herb-700 underline">
        {t("success.again")}
      </button>
    </div>
  );
}
