import { test } from "node:test";
import assert from "node:assert/strict";
import { registrationSchema } from "../src/schema.ts";
import { maskEmail, maskPhone, maskRegisterNumber } from "../src/mask.ts";

const base = {
  qualification: "doctor_bsms",
  register_number: " tn/sc-1234 ",
  title: "dr",
  gender: "female",
  full_name: "  Priya   Lakshmi ",
  age: "34",
  phone: "+91 98765 43210",
  work_email: " Priya@Example.COM ",
  service_type: "state_govt",
  service_other: "",
  state_id: 33,
  district_id: 5,
  taluk_village: "  tambaram  east ",
  consent_given: true,
  consent_version: "v1",
};

test("normalizes a valid registration", () => {
  const r = registrationSchema.safeParse(base);
  assert.ok(r.success, JSON.stringify(r.error?.issues));
  assert.equal(r.data.register_number, "TN/SC-1234");
  assert.equal(r.data.full_name, "Priya Lakshmi");
  assert.equal(r.data.phone, "9876543210");
  assert.equal(r.data.work_email, "priya@example.com");
  assert.equal(r.data.taluk_village, "Tambaram East");
  assert.equal(r.data.age, 34);
  assert.equal(r.data.service_other, null);
});

test("blocks under-18", () => {
  const r = registrationSchema.safeParse({ ...base, age: 17 });
  assert.ok(!r.success);
  assert.equal(r.error.issues[0]?.message, "err.under_18");
});

test("rejects bad phone, email, register number", () => {
  assert.ok(!registrationSchema.safeParse({ ...base, phone: "5123456789" }).success);
  assert.ok(!registrationSchema.safeParse({ ...base, work_email: "nope" }).success);
  assert.ok(!registrationSchema.safeParse({ ...base, register_number: "AB" }).success);
  assert.ok(!registrationSchema.safeParse({ ...base, register_number: "AB#123" }).success);
});

test("others needs a description", () => {
  assert.ok(!registrationSchema.safeParse({ ...base, service_type: "others", service_other: "" }).success);
  const ok = registrationSchema.safeParse({ ...base, service_type: "others", service_other: "Private hospital" });
  assert.ok(ok.success);
  assert.equal(ok.data.service_other, "Private hospital");
});

test("students are forced to not_applicable", () => {
  const r = registrationSchema.safeParse({ ...base, qualification: "ug_student", service_type: "central_govt" });
  assert.ok(r.success);
  assert.equal(r.data.service_type, "not_applicable");
});

test("doctors cannot pick not_applicable", () => {
  assert.ok(!registrationSchema.safeParse({ ...base, service_type: "not_applicable" }).success);
});

test("consent is required and extra fields are rejected", () => {
  assert.ok(!registrationSchema.safeParse({ ...base, consent_given: false }).success);
  assert.ok(!registrationSchema.safeParse({ ...base, is_demo: true }).success);
});

test("masking", () => {
  assert.equal(maskPhone("+919876543210"), "+91 98•••••210");
  assert.equal(maskRegisterNumber("ABC12345"), "ABC•••45");
  assert.equal(maskEmail("priya.s@example.com"), "pr•••@ex•••.com");
});
