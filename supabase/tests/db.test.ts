// Runs every migration + the states/districts seed against an in-memory Postgres
// (PGlite) with small stand-ins for Supabase's auth/storage schemas, then checks the
// security rules: RLS, the insert function, MFA (aal2) gating, append-only audit log,
// and storage policies. No network, no keys.   Run: npm run test:db
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { citext } from "@electric-sql/pglite/contrib/citext";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const db = new PGlite({ extensions: { pg_trgm, citext, pgcrypto } });

const OWNER = "11111111-1111-4111-8111-111111111111";
const STRANGER = "22222222-2222-4222-8222-222222222222";
const GATE = "test-gate-secret";

const SUPABASE_STUBS = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema extensions; grant usage on schema extensions to anon, authenticated;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as
    $$ select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb) $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on all functions in schema auth to anon, authenticated;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean,
    file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text,
    name text, owner uuid, created_at timestamptz not null default now(), unique (bucket_id, name));
  alter table storage.objects enable row level security;
  grant usage on schema storage to anon, authenticated;
  grant select, insert, update, delete on storage.objects to anon, authenticated;
  create publication supabase_realtime;
  grant usage on schema public to anon, authenticated;
  -- Supabase's real defaults: everything granted to the API roles. Our migrations must undo this.
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
`;

async function as(role: "anon" | "authenticated" | null, claims: Record<string, unknown> | null) {
  await db.exec(`reset role; select set_config('request.jwt.claims', '${claims ? JSON.stringify(claims) : ""}', false);`);
  if (role) await db.exec(`set role ${role}`);
}
const asAnon = () => as("anon", { role: "anon" });
const asOwner = (aal = "aal2") => as("authenticated", { sub: OWNER, role: "authenticated", aal });
const asStranger = () => as("authenticated", { sub: STRANGER, role: "authenticated", aal: "aal2" });
const asAdmin = () => as(null, null);

async function rejects(sql: string, params: unknown[] = []) {
  await assert.rejects(db.query(sql, params));
}

let madurai = 0;
let chennai = 0;
let ernakulam = 0;

async function uploadPhoto(): Promise<string> {
  const path = `pending/${crypto.randomUUID()}.jpg`;
  await asAnon();
  await db.query(`insert into storage.objects (bucket_id, name) values ('profile-photos', $1)`, [path]);
  return path;
}

function payload(over: Record<string, unknown> = {}) {
  return {
    gate: GATE,
    qualification: "pg_student",
    register_number: "pg/2024-001",
    title: "dr",
    gender: "female",
    full_name: " Priya  Lakshmi ",
    age: 26,
    phone: "9876543210",
    work_email: "Priya@Example.com",
    service_type: "not_applicable",
    service_other: null,
    state_id: 33,
    district_id: madurai,
    taluk_village: "thiruparankundram",
    consent_given: true,
    consent_version: "v1",
    ...over,
  };
}

async function submit(p: Record<string, unknown>) {
  await asAnon();
  const r = await db.query<{ r: Record<string, unknown> }>(`select public.submit_registration($1::jsonb) as r`, [JSON.stringify(p)]);
  return r.rows[0]!.r;
}

before(async () => {
  await db.exec(SUPABASE_STUBS);
  const mig = join(root, "supabase", "migrations");
  for (const f of readdirSync(mig).filter((x) => x.endsWith(".sql")).sort()) {
    try {
      await db.exec(readFileSync(join(mig, f), "utf8"));
    } catch (e) {
      throw new Error(`${f}: ${(e as Error).message}`);
    }
  }
  await db.exec(readFileSync(join(root, "supabase", "seed", "states_districts.sql"), "utf8"));
  await db.exec(`insert into auth.users (id) values ('${OWNER}'), ('${STRANGER}');
    insert into public.owners (user_id) values ('${OWNER}');
    insert into private.app_config (key, value) values ('register_gate_sha256', encode(extensions.digest('${GATE}', 'sha256'), 'hex'));`);
  const d = await db.query<{ id: number; name: string }>(`select id, name from public.districts where name in ('Madurai','Chennai','Ernakulam')`);
  for (const row of d.rows) {
    if (row.name === "Madurai") madurai = row.id;
    if (row.name === "Chennai") chennai = row.id;
    if (row.name === "Ernakulam") ernakulam = row.id;
  }
});

test("seed: Tamil Nadu has all 38 districts with Tamil names", async () => {
  await asAdmin();
  const r = await db.query<{ n: number; ta: number }>(
    `select count(*)::int n, count(name_ta)::int ta from public.districts where state_id = 33`,
  );
  assert.deepEqual(r.rows[0], { n: 38, ta: 38 });
  const s = await db.query<{ n: number }>(`select count(*)::int n from public.states`);
  assert.equal(s.rows[0]!.n, 36);
});

test("anon can read states/districts but not registrations, owners or audit_log", async () => {
  await asAnon();
  const s = await db.query(`select 1 from public.states limit 1`);
  assert.equal(s.rows.length, 1);
  await rejects(`select * from public.registrations`);
  await rejects(`select * from public.owners`);
  await rejects(`select * from public.audit_log`);
  await rejects(`insert into public.registrations (reg_code) values ('x')`);
  await rejects(`select * from public.reg_filter('{}')`);
  await rejects(`select * from public.count_by('state', '{}')`);
  await rejects(`select public.reg_summary('{}')`);
});

test("submit_registration: gate secret required", async () => {
  const photo = await uploadPhoto();
  assert.deepEqual(await submit(payload({ gate: "wrong", photo_path: photo })), { ok: false, code: "FORBIDDEN" });
  assert.deepEqual(await submit({ ...payload({ photo_path: photo }), gate: undefined }), { ok: false, code: "FORBIDDEN" });
});

test("submit_registration: happy path normalizes and returns only reg_code", async () => {
  const photo = await uploadPhoto();
  const r = await submit(payload({ photo_path: photo }));
  assert.equal(r.ok, true);
  assert.match(String(r.reg_code), /^NIS-\d{2}-[A-HJ-KM-NP-Z2-9]{5}$/);
  assert.deepEqual(Object.keys(r).sort(), ["ok", "reg_code"]);
  await asAdmin();
  const row = (await db.query<Record<string, unknown>>(`select * from public.registrations where photo_path = $1`, [photo])).rows[0]!;
  assert.equal(row.phone, "+919876543210");
  assert.equal(row.work_email, "priya@example.com");
  assert.equal(row.register_number, "PG/2024-001");
  assert.equal(row.full_name, "Priya Lakshmi");
  assert.equal(row.taluk_village, "Thiruparankundram");
  assert.equal(row.service_type, "not_applicable");
  assert.equal(row.is_demo, false);
});

test("submit_registration: duplicates name the field and reveal nothing", async () => {
  const p1 = await uploadPhoto();
  assert.deepEqual(await submit(payload({ photo_path: p1, register_number: "NEW-1", work_email: "n1@example.com" })), {
    ok: false, code: "ALREADY_REGISTERED", field: "phone",
  });
  assert.deepEqual(await submit(payload({ photo_path: p1, register_number: "NEW-1", phone: "9000000001", work_email: "PRIYA@example.com" })), {
    ok: false, code: "ALREADY_REGISTERED", field: "email",
  });
  assert.deepEqual(await submit(payload({ photo_path: p1, phone: "9000000001", work_email: "n1@example.com" })), {
    ok: false, code: "ALREADY_REGISTERED", field: "register_number",
  });
});

test("submit_registration: rejects under-18, wrong district, bad photo, missing consent, bad service", async () => {
  const p = await uploadPhoto();
  const fresh = { photo_path: p, phone: "9000000002", work_email: "x2@example.com", register_number: "X-2" };
  assert.deepEqual(await submit(payload({ ...fresh, age: 17 })), { ok: false, code: "VALIDATION", field: "age" });
  assert.deepEqual(await submit(payload({ ...fresh, district_id: ernakulam })), { ok: false, code: "VALIDATION", field: "district_id" });
  assert.deepEqual(await submit(payload({ ...fresh, consent_given: false })), { ok: false, code: "VALIDATION", field: "consent_given" });
  assert.deepEqual(await submit(payload({ ...fresh, phone: "5123456789" })), { ok: false, code: "VALIDATION", field: "phone" });
  assert.deepEqual(await submit(payload({ ...fresh, qualification: "doctor_bsms", service_type: "others", service_other: "x" })), {
    ok: false, code: "VALIDATION", field: "service_other",
  });
  assert.deepEqual(await submit(payload({ ...fresh, photo_path: "pending/../../etc.jpg" })), { ok: false, code: "PHOTO" });
  // a path in the right format that was never uploaded
  assert.deepEqual(await submit(payload({ ...fresh, photo_path: `pending/${crypto.randomUUID()}.jpg` })), { ok: false, code: "PHOTO" });
  // photo already linked to the first registration
  await asAdmin();
  const used = (await db.query<{ p: string }>(`select photo_path p from public.registrations limit 1`)).rows[0]!.p;
  assert.deepEqual(await submit(payload({ ...fresh, photo_path: used })), { ok: false, code: "PHOTO" });
  // a valid doctor with "others" works
  const ok = await submit(payload({ ...fresh, qualification: "md_siddha", service_type: "others", service_other: "Private clinic", district_id: chennai }));
  assert.equal(ok.ok, true);
});

test("storage: anon may only insert pending/<uuid>.jpg and cannot read objects", async () => {
  await asAnon();
  await rejects(`insert into storage.objects (bucket_id, name) values ('profile-photos', 'public/x.jpg')`);
  await rejects(`insert into storage.objects (bucket_id, name) values ('profile-photos', 'pending/priya.jpg')`);
  await rejects(`insert into storage.objects (bucket_id, name) values ('other-bucket', 'pending/${crypto.randomUUID()}.jpg')`);
  const r = await db.query(`select * from storage.objects`);
  assert.equal(r.rows.length, 0, "anon must not list photos");
});

test("owners need TOTP (aal2); strangers and aal1 see nothing", async () => {
  await asStranger();
  assert.equal((await db.query(`select * from public.registrations`)).rows.length, 0);
  assert.equal((await db.query(`select * from storage.objects`)).rows.length, 0);
  await rejects(`select * from public.count_by('state', '{}')`);

  await asOwner("aal1");
  assert.equal((await db.query(`select * from public.registrations`)).rows.length, 0);
  const st = await db.query<{ s: boolean }>(`select public.owner_status() s`);
  assert.equal(st.rows[0]!.s, true);

  await asOwner("aal2");
  assert.equal((await db.query(`select * from public.registrations`)).rows.length, 2);
  assert.ok((await db.query(`select * from storage.objects`)).rows.length >= 2);
});

test("analytics functions return counts for owners", async () => {
  await asOwner();
  const s = await db.query<{ r: Record<string, number> }>(`select public.reg_summary('{}') r`);
  assert.equal(s.rows[0]!.r.total, 2);
  assert.equal(s.rows[0]!.r.today, 2);
  const byState = await db.query<{ label: string; n: number }>(`select label, n::int from public.count_by('state', '{}')`);
  assert.deepEqual(byState.rows, [{ label: "Tamil Nadu", n: 2 }]);
  const pg = await db.query<{ n: number }>(
    `select coalesce(sum(n),0)::int n from public.count_by('district', $1::jsonb)`,
    [JSON.stringify({ state_id: 33, district_id: madurai, qualifications: ["pg_student"] })],
  );
  assert.equal(pg.rows[0]!.n, 1);
  const age = await db.query(`select * from public.count_by('age_group', '{"age_min": 20}')`);
  assert.ok(age.rows.length >= 1);
  const search = await db.query(`select * from public.reg_filter('{"search": "100%_"}')`);
  assert.equal(search.rows.length, 0);
  for (const dim of ["district_qualification", "taluk", "qualification", "service_type", "gender", "day"]) {
    await db.query(`select * from public.count_by($1, '{}')`, [dim]);
  }
});

test("audit_log is append-only for everyone", async () => {
  await asOwner();
  await db.query(`insert into public.audit_log (action, details) values ('dashboard.login', '{}')`);
  await rejects(`insert into public.audit_log (actor, action) values ('${STRANGER}', 'forged.entry')`);
  await rejects(`update public.audit_log set action = 'x'`);
  await rejects(`delete from public.audit_log`);
  await asStranger();
  await rejects(`insert into public.audit_log (action) values ('stranger.write')`);
  await asAdmin();
  await rejects(`update public.audit_log set action = 'tampered'`);
  await rejects(`delete from public.audit_log`);
  const n = await db.query<{ n: number }>(`select count(*)::int n from public.audit_log`);
  assert.equal(n.rows[0]!.n, 1);
});

test("demo data: 800 rows load, every row valid, purge removes them", async () => {
  await asAdmin();
  const before = (await db.query<{ n: number }>(`select count(*)::int n from public.registrations`)).rows[0]!.n;
  await db.exec(readFileSync(join(root, "supabase", "dist", "demo_data.sql"), "utf8"));
  const r = await db.query<{ n: number; tn: number; districts: number }>(
    `select count(*)::int n, count(*) filter (where state_id = 33)::int tn, count(distinct district_id)::int districts
     from public.registrations where is_demo`,
  );
  assert.equal(r.rows[0]!.n, 800, "all 800 demo rows inserted (district names matched)");
  assert.ok(r.rows[0]!.tn > 520 && r.rows[0]!.tn < 680, `~75% Tamil Nadu, got ${r.rows[0]!.tn}`);
  await asOwner();
  const s = await db.query<{ r: Record<string, number> }>(`select public.reg_summary('{}') r`);
  assert.equal(s.rows[0]!.r.demo, 800);
  await asAdmin();
  await db.exec(readFileSync(join(root, "supabase", "seed", "purge_demo.sql"), "utf8"));
  const after = (await db.query<{ n: number }>(`select count(*)::int n from public.registrations`)).rows[0]!.n;
  assert.equal(after, before);
});
