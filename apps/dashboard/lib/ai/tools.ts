import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { GENDERS, QUALIFICATIONS, SERVICE_TYPES } from "@nis-activity/shared";
import { PERSON_COLUMNS, type Filters, type Person } from "@/lib/types";
import { resolveDistrict, resolveState, type DistrictPlace, type Place } from "./locations";

// The AI never writes SQL. It can only call these fixed, read-only tools, whose arguments
// are validated here. Tools run with the owner's own session, so RLS still applies.
//
// PRIVACY: list tools send rows straight to the UI table. The model only ever receives
// counts and metadata. Phone, email, register number and photos never reach the model.

const opt = <T extends z.ZodTypeAny>(s: T) => z.preprocess((v) => (v === null || v === "" ? undefined : v), s.optional());
const Qual = z.enum(QUALIFICATIONS);
const common = {
  qualification: opt(z.preprocess((v) => (typeof v === "string" ? [v] : v), z.array(Qual).min(1).max(6))),
  service_type: opt(z.enum(SERVICE_TYPES)),
  gender: opt(z.enum(GENDERS)),
  age_min: opt(z.coerce.number().int().min(0).max(120)),
  age_max: opt(z.coerce.number().int().min(0).max(120)),
};
const place = {
  state: opt(z.string().max(60)),
  district: opt(z.string().max(60)),
  taluk_village: opt(z.string().max(80)),
};

export const toolArgs = {
  get_summary: z.object({ ...common, ...place }),
  count_by_state: z.object({ ...common }),
  count_by_district: z.object({ ...common, state: opt(z.string().max(60)) }),
  count_by_taluk: z.object({ ...common, state: opt(z.string().max(60)), district: opt(z.string().max(60)) }),
  top_districts: z.object({ ...common, state: opt(z.string().max(60)), limit: opt(z.coerce.number().int().min(1).max(20)) }),
  list_people: z.object({
    ...common,
    ...place,
    name_contains: opt(z.string().max(60)),
    register_number: opt(z.string().max(30)),
    registered_since: opt(z.string().max(30)),
    limit: opt(z.coerce.number().int().min(1).max(500)),
  }),
  recent_registrations: z.object({ limit: opt(z.coerce.number().int().min(1).max(50)) }),
} as const;
export type ToolName = keyof typeof toolArgs;

const filterProps = {
  qualification: {
    type: "array",
    items: { type: "string", enum: [...QUALIFICATIONS] },
    description:
      "One or more of: ug_student (UG/BSMS student), pg_student (PG/MD Siddha student), doctor_bsms (BSMS doctor), md_siddha (MD(S) doctor), phd, volunteer. 'Doctors' in general = [doctor_bsms, md_siddha]. 'Students' = [ug_student, pg_student].",
  },
  service_type: { type: "string", enum: [...SERVICE_TYPES], description: "state_govt, central_govt, others, not_applicable (students/volunteers)" },
  gender: { type: "string", enum: [...GENDERS] },
  age_min: { type: "integer", description: "inclusive, e.g. 'above 40' -> 41, '40 and above' -> 40" },
  age_max: { type: "integer", description: "inclusive" },
};
const stateProp = { type: "string", description: "State name as the user typed it (English or Tamil); the server fuzzy-matches it" };
const districtProp = { type: "string", description: "District or city name as typed (e.g. Madras, Trichy, Nellai, மதுரை); fuzzy-matched" };
const talukProp = { type: "string", description: "Taluk or village name" };

// Groq validates tool-call arguments against this schema, and models such as gpt-oss fill
// unused optional fields with null. Without null allowed, Groq aborts the stream with
// "tool call validation failed". Zod (opt() above) already treats null as "not set".
const nullable = (schema: unknown): unknown => {
  const s = schema as { type?: string; enum?: unknown[] };
  if (typeof s.type !== "string") return schema;
  return { ...s, type: [s.type, "null"], ...(s.enum ? { enum: [...s.enum, null] } : {}) };
};
const fn = (name: string, description: string, properties: Record<string, unknown>, required: string[] = []) => ({
  type: "function" as const,
  function: {
    name,
    description,
    parameters: {
      type: "object",
      properties: Object.fromEntries(Object.entries(properties).map(([k, v]) => [k, required.includes(k) ? v : nullable(v)])),
      required,
    },
  },
});

export const toolDefinitions = [
  fn("get_summary", "Total count plus breakdowns by qualification, service, gender and age group. Use for any 'how many' question, with filters and an optional place.", {
    ...filterProps,
    state: stateProp,
    district: districtProp,
    taluk_village: talukProp,
  }),
  fn("count_by_state", "Registrations per state.", { ...filterProps }),
  fn("count_by_district", "Registrations per district within one state.", { ...filterProps, state: stateProp }, ["state"]),
  fn("count_by_taluk", "Registrations per taluk/village, optionally within a state and/or district.", { ...filterProps, state: stateProp, district: districtProp }),
  fn("top_districts", "Districts with the most registrations (optionally within a state, with filters).", {
    ...filterProps,
    state: stateProp,
    limit: { type: "integer", minimum: 1, maximum: 20 },
  }),
  fn(
    "list_people",
    "Show matching people to the user in a table. You will NOT see the people, only how many matched. Use when the user asks to list/show/who.",
    {
      ...filterProps,
      state: stateProp,
      district: districtProp,
      taluk_village: talukProp,
      name_contains: { type: "string" },
      register_number: { type: "string" },
      registered_since: { type: "string", description: "ISO date YYYY-MM-DD (India time); 'today' allowed" },
      limit: { type: "integer", minimum: 1, maximum: 500 },
    },
  ),
  fn("recent_registrations", "Show the newest registrations to the user in a table (you only get the count).", {
    limit: { type: "integer", minimum: 1, maximum: 50 },
  }),
];

export type Ctx = { supabase: SupabaseClient; states: Place[]; districts: DistrictPlace[] };
export type TablePayload = { title: string; matched: number; rows: Person[] };
export type ToolResult = { forModel: Record<string, unknown>; table?: TablePayload; rowCount?: number };

type Located = { filters: Filters; applied: Record<string, unknown> } | { error: Record<string, unknown> };

function istDayStart(date?: string): string {
  const d = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  return `${d}T00:00:00+05:30`;
}

function locate(ctx: Ctx, a: { state?: string; district?: string; taluk_village?: string; qualification?: string[]; service_type?: string; gender?: string; age_min?: number; age_max?: number }): Located {
  const filters: Filters = {};
  const applied: Record<string, unknown> = {};
  if (a.state) {
    const r = resolveState(a.state, ctx.states);
    if (r.kind === "none") return { error: { error: "unknown_state", typed: a.state } };
    if (r.kind === "ambiguous") return { error: { error: "ambiguous_state", typed: a.state, candidates: r.candidates.map((c) => c.name) } };
    filters.state_id = r.match.id;
    applied.state = r.match.name;
  }
  if (a.district) {
    const r = resolveDistrict(a.district, ctx.districts, filters.state_id);
    if (r.kind === "ambiguous") {
      return {
        error: {
          error: "ambiguous_district",
          typed: a.district,
          candidates: r.candidates.map((c) => `${c.name} (${ctx.states.find((s) => s.id === c.state_id)?.name})`),
          instruction: "Ask the user which one they meant.",
        },
      };
    }
    if (r.kind === "ok") {
      filters.district_id = r.match.id;
      filters.state_id = r.match.state_id;
      applied.district = r.match.name;
      applied.state = ctx.states.find((s) => s.id === r.match.state_id)?.name;
    } else {
      // Not a district: treat it as a town/taluk/village name.
      filters.taluk_contains = a.district;
      applied.taluk_or_village_contains = a.district;
    }
  }
  if (a.taluk_village) {
    filters.taluk_contains = a.taluk_village;
    applied.taluk_or_village_contains = a.taluk_village;
  }
  if (a.qualification?.length) filters.qualifications = a.qualification as Filters["qualifications"];
  if (a.service_type) filters.service_type = a.service_type as Filters["service_type"];
  if (a.gender) filters.gender = a.gender as Filters["gender"];
  if (a.age_min !== undefined) filters.age_min = a.age_min;
  if (a.age_max !== undefined) filters.age_max = a.age_max;
  for (const k of ["qualification", "service_type", "gender", "age_min", "age_max"] as const) if (a[k] !== undefined) applied[k] = a[k];
  return { filters, applied };
}

async function countBy(ctx: Ctx, dim: string, f: Filters): Promise<{ name: string; count: number }[]> {
  const { data, error } = await ctx.supabase.rpc("count_by", { dim, f });
  if (error) throw new Error("query failed");
  return ((data as { label: string; n: number }[]) ?? []).map((r) => ({ name: r.label, count: Number(r.n) }));
}
const toObj = (rows: { name: string; count: number }[]) => Object.fromEntries(rows.map((r) => [r.name, r.count]));

export async function runTool(name: ToolName, rawArgs: unknown, ctx: Ctx): Promise<ToolResult> {
  const parsed = toolArgs[name].safeParse(rawArgs ?? {});
  if (!parsed.success) return { forModel: { error: "invalid_arguments", details: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).slice(0, 5) } };
  const a = parsed.data as Record<string, never>;

  if (name === "recent_registrations") {
    const limit = (a as { limit?: number }).limit ?? 10;
    const { data, error } = await ctx.supabase.from("registrations").select(PERSON_COLUMNS).order("created_at", { ascending: false }).limit(limit);
    if (error) throw new Error("query failed");
    const rows = (data as unknown as Person[]) ?? [];
    return { forModel: { shown_in_table: true, shown: rows.length }, table: { title: `Latest ${rows.length} registrations`, matched: rows.length, rows }, rowCount: rows.length };
  }

  if (name === "count_by_district" && !(a as { state?: string }).state) (a as { state?: string }).state = "Tamil Nadu";
  const loc = locate(ctx, a);
  if ("error" in loc) return { forModel: loc.error };
  const { filters, applied } = loc;

  switch (name) {
    case "get_summary": {
      const [{ data: s, error }, q, sv, g, ag] = await Promise.all([
        ctx.supabase.rpc("reg_summary", { f: filters }),
        countBy(ctx, "qualification", filters),
        countBy(ctx, "service_type", filters),
        countBy(ctx, "gender", filters),
        countBy(ctx, "age_group", filters),
      ]);
      if (error) throw new Error("query failed");
      const sum = s as { total: number; today: number; last_7_days: number; states: number; districts: number };
      return {
        forModel: {
          filters_applied: applied,
          total: sum.total,
          registered_today: sum.today,
          last_7_days: sum.last_7_days,
          states_covered: sum.states,
          districts_covered: sum.districts,
          by_qualification: toObj(q),
          by_service: toObj(sv),
          by_gender: toObj(g),
          by_age_group: toObj(ag),
        },
      };
    }
    case "count_by_state":
      return { forModel: { filters_applied: applied, states: await countBy(ctx, "state", filters) } };
    case "count_by_district":
      return { forModel: { filters_applied: applied, districts: await countBy(ctx, "district", filters) } };
    case "count_by_taluk":
      return { forModel: { filters_applied: applied, taluks_or_villages: (await countBy(ctx, "taluk", filters)).slice(0, 60) } };
    case "top_districts": {
      const limit = (a as { limit?: number }).limit ?? 5;
      return { forModel: { filters_applied: applied, top_districts: (await countBy(ctx, "district", filters)).slice(0, limit) } };
    }
    case "list_people": {
      const x = a as { name_contains?: string; register_number?: string; registered_since?: string; limit?: number };
      const f: Filters = { ...filters };
      if (x.name_contains) f.search = x.name_contains;
      if (x.register_number) f.search = x.register_number;
      if (x.registered_since) f.since = istDayStart(x.registered_since === "today" ? undefined : x.registered_since);
      const limit = x.limit ?? 500;
      const { data, count, error } = await ctx.supabase
        .rpc("reg_filter", { f }, { count: "exact" })
        .select(PERSON_COLUMNS)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw new Error("query failed");
      const rows = (data as unknown as Person[]) ?? [];
      const matched = count ?? rows.length;
      const title = Object.values(applied).length ? `People · ${Object.values(applied).flat().join(" · ")}` : "People";
      return {
        // metadata only: the model never sees who these people are
        forModel: { matched, shown_in_table: rows.length > 0, shown: rows.length, filters_applied: { ...applied, name_or_number_search: x.name_contains || x.register_number ? true : undefined, since: f.since } },
        table: rows.length ? { title, matched, rows } : undefined,
        rowCount: rows.length,
      };
    }
  }
  return { forModel: { error: "unknown_tool" } };
}
