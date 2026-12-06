// Shared enums and constants. These must match the Postgres enums in
// supabase/migrations/0001_schema.sql exactly.

export const QUALIFICATIONS = [
  "ug_student",
  "pg_student",
  "doctor_bsms",
  "md_siddha",
  "phd",
  "volunteer",
] as const;
export type Qualification = (typeof QUALIFICATIONS)[number];

export const TITLES = ["dr", "mr", "ms", "mrs"] as const;
export type Title = (typeof TITLES)[number];

export const GENDERS = ["male", "female", "other", "prefer_not_to_say"] as const;
export type Gender = (typeof GENDERS)[number];

export const SERVICE_TYPES = ["state_govt", "central_govt", "others", "not_applicable"] as const;
export type ServiceType = (typeof SERVICE_TYPES)[number];

/** Students and volunteers have no service; we store `not_applicable` for them. */
export const NO_SERVICE_QUALIFICATIONS: readonly Qualification[] = ["ug_student", "pg_student", "volunteer"];
export const needsService = (q: Qualification) => !NO_SERVICE_QUALIFICATIONS.includes(q);

export const CONSENT_VERSION = "v1";

// DPDP Act 2023: under-18s need verifiable parental consent, which Phase 1 does not
// implement. So registration is 18+ only, enforced in the UI, the API (zod) and the DB.
// REVISIT: if minors must register later, add a verifiable guardian-consent flow first.
export const MIN_AGE = 18;
export const MAX_AGE = 90;

export const PHOTO_MAX_BYTES = 1024 * 1024; // bucket limit
export const PHOTO_SIZE_PX = 600;
export const DEMO_PHOTO_PATH = "demo/placeholder";

export const QUALIFICATION_LABELS: Record<Qualification, string> = {
  ug_student: "UG student (BSMS)",
  pg_student: "PG student (MD Siddha)",
  doctor_bsms: "Doctor (BSMS)",
  md_siddha: "MD (S)",
  phd: "PhD",
  volunteer: "Volunteer",
};

export const QUALIFICATION_SHORT: Record<Qualification, string> = {
  ug_student: "UG",
  pg_student: "PG",
  doctor_bsms: "BSMS",
  md_siddha: "MD (S)",
  phd: "PhD",
  volunteer: "Volunteer",
};

export const SERVICE_LABELS: Record<ServiceType, string> = {
  state_govt: "State Govt",
  central_govt: "Central Govt",
  others: "Others",
  not_applicable: "N.A.",
};

export const GENDER_LABELS: Record<Gender, string> = {
  male: "Male",
  female: "Female",
  other: "Other",
  prefer_not_to_say: "Prefer not to say",
};

export const TITLE_LABELS: Record<Title, string> = { dr: "Dr", mr: "Mr", ms: "Ms", mrs: "Mrs" };

export const AGE_GROUPS = ["18-24", "25-34", "35-44", "45-54", "55+"] as const;

export const TAMIL_NADU_STATE_ID = 33;
