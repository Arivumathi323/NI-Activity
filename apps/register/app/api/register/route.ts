import { NextResponse, type NextRequest } from "next/server";
import { issuesToFieldErrors, registrationSchema, PHOTO_MAX_BYTES, type SubmitResult } from "@nis-activity/shared";
import { rateLimit } from "@/lib/server/rateLimit";
import { verifyTurnstile } from "@/lib/server/turnstile";
import { supabaseAnon } from "@/lib/server/supabase";
import { isJpeg, stripJpegMetadata } from "@/lib/server/jpeg";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY = PHOTO_MAX_BYTES + 64 * 1024;

function reply(body: SubmitResult, status = 200, extra?: Record<string, string>) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...extra } });
}

function clientIp(req: NextRequest): string | null {
  // On Vercel, x-forwarded-for is set by the platform (first entry = client).
  const fwd = req.headers.get("x-forwarded-for");
  return fwd?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || null;
}

export async function POST(req: NextRequest) {
  // Same-origin only (the form is served from this site).
  const origin = req.headers.get("origin");
  if (origin && origin !== req.nextUrl.origin) return reply({ ok: false, code: "SERVER" }, 403);

  const len = Number(req.headers.get("content-length") ?? "0");
  if (len > MAX_BODY) return reply({ ok: false, code: "PHOTO" }, 413);

  // 1. rate limit (cheap, before calling anyone)
  const ip = clientIp(req);
  const max = Number(process.env.RATE_LIMIT_MAX ?? "5") || 5;
  const rl = rateLimit(ip ?? "unknown", max);
  if (!rl.ok) return reply({ ok: false, code: "RATE_LIMITED" }, 429, { "Retry-After": String(rl.retryAfterSec) });

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return reply({ ok: false, code: "SERVER" }, 400);
  }

  // 2. Turnstile, server-side, before anything is uploaded
  const token = form.get("turnstile");
  if (typeof token !== "string" || !(await verifyTurnstile(token, ip))) {
    return reply({ ok: false, code: "CAPTCHA" }, 400);
  }

  // 3. validate with the shared schema
  let raw: unknown;
  try {
    const data = form.get("data");
    raw = typeof data === "string" && data.length < 8000 ? JSON.parse(data) : null;
  } catch {
    raw = null;
  }
  const parsed = registrationSchema.safeParse(raw);
  if (!parsed.success) return reply({ ok: false, code: "VALIDATION", fields: issuesToFieldErrors(parsed.error) }, 422);

  // photo: JPEG only, size-limited, metadata stripped again
  const photo = form.get("photo");
  if (!(photo instanceof Blob) || photo.size === 0 || photo.size > PHOTO_MAX_BYTES) {
    return reply({ ok: false, code: "PHOTO" }, 422);
  }
  let bytes: Uint8Array;
  try {
    const original = new Uint8Array(await photo.arrayBuffer());
    if (!isJpeg(original)) return reply({ ok: false, code: "PHOTO" }, 422);
    bytes = stripJpegMetadata(original);
  } catch {
    return reply({ ok: false, code: "PHOTO" }, 422);
  }

  const gate = process.env.REGISTER_GATE_SECRET;
  if (!gate) {
    console.error("[register] REGISTER_GATE_SECRET missing");
    return reply({ ok: false, code: "SERVER" }, 500);
  }

  try {
    const supabase = supabaseAnon();
    // Random path; never the person's name, phone or register number.
    const path = `pending/${crypto.randomUUID()}.jpg`;
    const up = await supabase.storage.from("profile-photos").upload(path, bytes, {
      contentType: "image/jpeg",
      upsert: false,
      cacheControl: "0",
    });
    if (up.error) {
      console.error("[register] photo upload failed", up.error.message);
      return reply({ ok: false, code: "SERVER" }, 502);
    }

    // 4. the only write path: submit_registration() with the anon key
    const { data, error } = await supabase.rpc("submit_registration", {
      payload: { ...parsed.data, photo_path: path, gate },
    });
    if (error) {
      console.error("[register] rpc failed", error.code);
      return reply({ ok: false, code: "SERVER" }, 502);
    }
    const result = data as { ok: boolean; code?: string; field?: string; reg_code?: string };
    if (result.ok && result.reg_code) return reply({ ok: true, reg_code: result.reg_code });
    if (result.code === "ALREADY_REGISTERED" && (result.field === "phone" || result.field === "email" || result.field === "register_number")) {
      return reply({ ok: false, code: "ALREADY_REGISTERED", field: result.field }, 409);
    }
    if (result.code === "VALIDATION") {
      return reply({ ok: false, code: "VALIDATION", fields: { [result.field ?? "_form"]: "err.invalid" } }, 422);
    }
    if (result.code === "PHOTO") return reply({ ok: false, code: "PHOTO" }, 422);
    console.error("[register] rejected", result.code);
    return reply({ ok: false, code: "SERVER" }, 500);
  } catch (e) {
    console.error("[register] unexpected", e instanceof Error ? e.name : "error");
    return reply({ ok: false, code: "SERVER" }, 500);
  }
}
