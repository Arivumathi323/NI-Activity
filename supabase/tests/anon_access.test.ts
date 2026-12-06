// LIVE security test against your real Supabase project, using ONLY the public anon key.
// Proves that the anon key cannot read registrations, owners, audit_log or photos.
//
//   1. create supabase/tests/.env with:
//        SUPABASE_URL=https://YOUR-PROJECT.supabase.co
//        SUPABASE_ANON_KEY=...
//   2. npm run test:security
//
// It uploads one tiny dummy JPEG to profile-photos/pending/ (that is the one thing anon may do);
// the dashboard's photo cleanup removes it after 24 h.
import { test } from "node:test";
import assert from "node:assert/strict";

const URL_ = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_ANON_KEY;
if (!URL_ || !KEY) {
  console.error("Set SUPABASE_URL and SUPABASE_ANON_KEY (see the comment at the top of this file).");
  process.exit(1);
}
const h = { apikey: KEY, Authorization: `Bearer ${KEY}` };
const json = { ...h, "Content-Type": "application/json" };

async function denied(res: Response) {
  if (res.status === 401 || res.status === 403 || res.status === 404) return true;
  const body = await res.text();
  // PostgREST returns 200 [] when RLS filters everything; that also counts as no access
  return res.ok && body.trim() === "[]";
}

test("anon cannot SELECT registrations / owners / audit_log", async () => {
  for (const table of ["registrations", "owners", "audit_log"]) {
    const res = await fetch(`${URL_}/rest/v1/${table}?select=*&limit=1`, { headers: h });
    assert.ok(await denied(res), `${table} must not be readable (status ${res.status})`);
  }
});

test("anon cannot call the analytics functions", async () => {
  for (const [fn, body] of [
    ["reg_filter", { f: {} }],
    ["count_by", { dim: "state", f: {} }],
    ["reg_summary", { f: {} }],
    ["orphan_photo_paths", {}],
  ] as const) {
    const res = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: "POST", headers: json, body: JSON.stringify(body) });
    assert.ok(!res.ok, `${fn} must be denied (status ${res.status})`);
  }
});

test("anon cannot insert directly, and submit_registration needs the gate secret", async () => {
  const ins = await fetch(`${URL_}/rest/v1/registrations`, { method: "POST", headers: json, body: JSON.stringify({ full_name: "x" }) });
  assert.ok(!ins.ok, `direct insert must fail (status ${ins.status})`);
  const rpc = await fetch(`${URL_}/rest/v1/rpc/submit_registration`, { method: "POST", headers: json, body: JSON.stringify({ payload: { full_name: "x" } }) });
  assert.equal(rpc.status, 200);
  assert.deepEqual(await rpc.json(), { ok: false, code: "FORBIDDEN" });
});

test("photos: bucket private; anon can upload only to pending/ and cannot list or download", async () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]);
  const bad = await fetch(`${URL_}/storage/v1/object/profile-photos/public/anon-test.jpg`, {
    method: "POST",
    headers: { ...h, "Content-Type": "image/jpeg" },
    body: jpeg,
  });
  assert.ok(!bad.ok, `upload outside pending/ must fail (status ${bad.status})`);

  const path = `pending/${crypto.randomUUID()}.jpg`;
  const up = await fetch(`${URL_}/storage/v1/object/profile-photos/${path}`, { method: "POST", headers: { ...h, "Content-Type": "image/jpeg" }, body: jpeg });
  assert.ok(up.ok, `upload to pending/ should work (status ${up.status}: ${await up.text()})`);

  const list = await fetch(`${URL_}/storage/v1/object/list/profile-photos`, { method: "POST", headers: json, body: JSON.stringify({ prefix: "pending/", limit: 10 }) });
  const listed = list.ok ? ((await list.json()) as unknown[]) : [];
  assert.equal(listed.length, 0, "anon must not list photos");

  const dl = await fetch(`${URL_}/storage/v1/object/authenticated/profile-photos/${path}`, { headers: h });
  assert.ok(!dl.ok, `anon must not download (status ${dl.status})`);
  const pub = await fetch(`${URL_}/storage/v1/object/public/profile-photos/${path}`);
  assert.ok(!pub.ok, `public URL must not work (status ${pub.status})`);
  const sign = await fetch(`${URL_}/storage/v1/object/sign/profile-photos/${path}`, { method: "POST", headers: json, body: JSON.stringify({ expiresIn: 60 }) });
  assert.ok(!sign.ok, `anon must not create signed URLs (status ${sign.status})`);
  const overwrite = await fetch(`${URL_}/storage/v1/object/profile-photos/${path}`, { method: "PUT", headers: { ...h, "Content-Type": "image/jpeg" }, body: jpeg });
  assert.ok(!overwrite.ok, `anon must not overwrite (status ${overwrite.status})`);
  const del = await fetch(`${URL_}/storage/v1/object/profile-photos/${path}`, { method: "DELETE", headers: h });
  assert.ok(!del.ok || (await del.text()).includes("[]"), `anon must not delete (status ${del.status})`);
});
