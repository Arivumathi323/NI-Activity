import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Deletes orphaned uploads (pending/ objects > 24 h old that no registration uses).
// Storage RLS only lets owners delete exactly those objects, never a linked photo.
export async function POST() {
  const auth = await requireOwner();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { data, error } = await auth.supabase.rpc("orphan_photo_paths");
  if (error) return NextResponse.json({ error: "failed" }, { status: 502 });
  const paths = (data as string[] | null) ?? [];
  let removed = 0;
  if (paths.length) {
    const { data: del, error: delErr } = await auth.supabase.storage.from("profile-photos").remove(paths);
    if (delErr) return NextResponse.json({ error: "failed" }, { status: 502 });
    removed = del?.length ?? 0;
  }
  await auth.supabase.from("audit_log").insert({ action: "photos.cleanup", details: { found: paths.length, removed } });
  return NextResponse.json({ found: paths.length, removed });
}
