import { NextResponse } from "next/server";

// Passing through proxy.ts refreshes the 30-minute inactivity cookie.
export async function POST() {
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
