import { z } from "zod";
import {
  CONSENT_VERSION,
  GENDERS,
  MAX_AGE,
  MIN_AGE,
  QUALIFICATIONS,
  SERVICE_TYPES,
  TITLES,
  needsService,
} from "./constants.ts";

// Error messages are i18n keys (see apps/register/lib/i18n.ts), never user data.

export const collapseSpaces = (s: string) => s.normalize("NFC").trim().replace(/\s+/g, " ");

/** Title Case for Latin words; other scripts (Tamil) are left as typed. */
export const titleCase = (s: string) =>
  collapseSpaces(s)
    .split(" ")
    .map((w) => (w ? w.charAt(0).toLocaleUpperCase("en-IN") + w.slice(1).toLocaleLowerCase("en-IN") : w))
    .join(" ");

export const normalizeRegisterNumber = (s: string) => s.normalize("NFC").replace(/\s+/g, "").toUpperCase();

/** Accepts "98765 43210", "+91 9876543210", "09876543210" and returns 10 digits. */
export const normalizePhoneDigits = (s: string) => {
  let d = s.replace(/[^\d]/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return d;
};

export const PHONE_RE = /^[6-9]\d{9}$/;
export const REGISTER_NUMBER_RE = /^[A-Z0-9/-]{3,30}$/;
export const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M} .'-]{1,99}$/u;
export const PLACE_RE = /^[\p{L}\p{M}0-9][\p{L}\p{M}0-9 .,'()-]{1,79}$/u;

const registerNumber = z
  .string({ error: "err.required" })
  .transform(normalizeRegisterNumber)
  .pipe(z.string().regex(REGISTER_NUMBER_RE, { error: "err.register_number" }));

const fullName = z
  .string({ error: "err.required" })
  .transform(collapseSpaces)
  .pipe(z.string().min(2, { error: "err.name" }).max(100, { error: "err.name" }).regex(NAME_RE, { error: "err.name" }));

const age = z.coerce
  .number({ error: "err.age" })
  .int({ error: "err.age" })
  .min(MIN_AGE, { error: "err.under_18" })
  .max(MAX_AGE, { error: "err.age" });

const phone = z
  .string({ error: "err.required" })
  .transform(normalizePhoneDigits)
  .pipe(z.string().regex(PHONE_RE, { error: "err.phone" }));

const email = z
  .string({ error: "err.required" })
  .transform((s) => s.trim().toLowerCase())
  .pipe(z.email({ error: "err.email" }).max(254, { error: "err.email" }));

const talukVillage = z
  .string({ error: "err.required" })
  .transform(titleCase)
  .pipe(z.string().min(2, { error: "err.taluk" }).max(80, { error: "err.taluk" }).regex(PLACE_RE, { error: "err.taluk" }));

export const registrationSchema = z
  .object({
    qualification: z.enum(QUALIFICATIONS, { error: "err.qualification" }),
    register_number: registerNumber,
    title: z.enum(TITLES, { error: "err.title" }),
    gender: z.enum(GENDERS, { error: "err.gender" }),
    full_name: fullName,
    age,
    phone,
    work_email: email,
    service_type: z.enum(SERVICE_TYPES, { error: "err.service" }),
    service_other: z
      .string()
      .transform(collapseSpaces)
      .nullish()
      .transform((v) => (v ? v : null)),
    state_id: z.coerce.number({ error: "err.state" }).int({ error: "err.state" }).positive({ error: "err.state" }),
    district_id: z.coerce.number({ error: "err.district" }).int({ error: "err.district" }).positive({ error: "err.district" }),
    taluk_village: talukVillage,
    consent_given: z.literal(true, { error: "err.consent" }),
    consent_version: z.literal(CONSENT_VERSION),
  })
  .strict()
  .transform((v) => {
    // Students and volunteers never have a service type.
    if (!needsService(v.qualification)) return { ...v, service_type: "not_applicable" as const, service_other: null };
    if (v.service_type !== "others") return { ...v, service_other: null };
    return v;
  })
  .superRefine((v, ctx) => {
    if (needsService(v.qualification) && v.service_type === "not_applicable") {
      ctx.addIssue({ code: "custom", path: ["service_type"], message: "err.service" });
    }
    if (v.service_type === "others" && (!v.service_other || v.service_other.length < 3 || v.service_other.length > 100)) {
      ctx.addIssue({ code: "custom", path: ["service_other"], message: "err.service_other" });
    }
  });

export type RegistrationInput = z.input<typeof registrationSchema>;
export type RegistrationPayload = z.output<typeof registrationSchema>;

/** Flattens zod issues to { field: i18nKey } (first issue per field). */
export function issuesToFieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_form");
    if (!out[key]) out[key] = issue.message.startsWith("err.") ? issue.message : "err.invalid";
  }
  return out;
}

export type SubmitResult =
  | { ok: true; reg_code: string }
  | { ok: false; code: "ALREADY_REGISTERED"; field: "phone" | "email" | "register_number" }
  | { ok: false; code: "VALIDATION"; fields: Record<string, string> }
  | { ok: false; code: "RATE_LIMITED" | "CAPTCHA" | "PHOTO" | "SERVER" };
