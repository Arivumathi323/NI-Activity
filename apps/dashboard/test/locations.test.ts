import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveDistrict, resolveState, type DistrictPlace, type Place } from "../lib/ai/locations.ts";
import { csvCell } from "../lib/csv.ts";

// Build the real place list from the seed file.
const seed = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../../supabase/seed/states_districts.sql"), "utf8");
const states: Place[] = [...seed.matchAll(/\((\d+),\s+'([^']+)', '([^']+)', \d+\)/g)].map((m) => ({ id: Number(m[1]), name: m[2]!, name_ta: m[3]! }));
let nextId = 1;
const districts: DistrictPlace[] = [...seed.matchAll(/\((3[34]), '([^']+)', '([^']+)'\)/g)].map((m) => ({ id: nextId++, state_id: Number(m[1]), name: m[2]!, name_ta: m[3]! }));
for (const m of seed.matchAll(/\((\d+), array\[([^\]]+)\]\)/g)) {
  for (const n of m[2]!.matchAll(/'([^']+)'/g)) districts.push({ id: nextId++, state_id: Number(m[1]), name: n[1]!, name_ta: null });
}

const d = (text: string, stateId?: number) => {
  const r = resolveDistrict(text, districts, stateId);
  return r.kind === "ok" ? r.match.name : r.kind;
};

test("seed parsed", () => {
  assert.equal(states.length, 36);
  assert.equal(districts.filter((x) => x.state_id === 33).length, 38);
});

test("English variants", () => {
  assert.equal(d("Madras"), "Chennai");
  assert.equal(d("Trichy"), "Tiruchirappalli");
  assert.equal(d("Nellai"), "Tirunelveli");
  assert.equal(d("kovai"), "Coimbatore");
  assert.equal(d("Tuticorin"), "Thoothukudi");
  assert.equal(d("Ooty"), "The Nilgiris");
  assert.equal(d("Nilgiris"), "The Nilgiris");
  assert.equal(d("Kanniyakumari"), "Kanyakumari");
  assert.equal(d("Villupuram"), "Viluppuram");
  assert.equal(d("madurai district"), "Madurai");
  assert.equal(d("Tirunelvelli"), "Tirunelveli", "typo");
  assert.equal(d("Coimbatur"), "Coimbatore", "typo");
});

test("Tamil spellings and case endings", () => {
  assert.equal(d("மதுரை"), "Madurai");
  assert.equal(d("மதுரையில்"), "Madurai");
  assert.equal(d("சென்னையில்"), "Chennai");
  assert.equal(d("சென்னையிலிருந்து"), "Chennai");
  assert.equal(d("திருநெல்வேலியில்"), "Tirunelveli");
  assert.equal(d("கடலூரில்"), "Cuddalore");
  assert.equal(d("நெல்லை"), "Tirunelveli");
  assert.equal(d("கோவையில்"), "Coimbatore");
});

test("ambiguous and unknown", () => {
  assert.equal(d("Bilaspur"), "ambiguous"); // Himachal Pradesh and Chhattisgarh
  assert.equal(d("Bilaspur", 22), "Bilaspur");
  assert.equal(d("Tambaram"), "none"); // a taluk, not a district
  assert.equal(d("xyzzy"), "none");
});

test("states", () => {
  const s = (t: string) => {
    const r = resolveState(t, states);
    return r.kind === "ok" ? r.match.name : r.kind;
  };
  assert.equal(s("TN"), "Tamil Nadu");
  assert.equal(s("tamilnadu"), "Tamil Nadu");
  assert.equal(s("தமிழ்நாட்டில்"), "Tamil Nadu");
  assert.equal(s("Pondicherry"), "Puducherry");
  assert.equal(s("kerala"), "Kerala");
});

test("csv formula injection is neutralised", () => {
  assert.equal(csvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)");
  assert.equal(csvCell("+91 98"), "'+91 98");
  assert.equal(csvCell('a,"b"'), '"a,""b"""');
});
