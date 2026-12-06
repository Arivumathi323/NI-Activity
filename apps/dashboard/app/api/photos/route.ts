import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireOwner } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PATH_RE = /^pending\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/;
const Body = z.object({ paths: z.array(z.string().regex(PATH_RE)).min(1).max(200) });

// Signed photo URLs, valid 5 minutes, created with the owner's own session
// (storage RLS: owners + aal2 only). Paths come in the POST body, never the URL.
export async function POST(req: NextRequest) {
  const auth = await requireOwner();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad request" }, { status: 400 });

  const { data, error } = await auth.supabase.storage.from("profile-photos").createSignedUrls(Array.from(new Set(parsed.data.paths)), 300);
  if (error) return NextResponse.json({ error: "failed" }, { status: 502 });
  const urls: Record<string, string> = {};
  for (const d of data) if (d.path && d.signedUrl) urls[d.path] = d.signedUrl;
  return NextResponse.json({ urls, expiresIn: 300 }, { headers: { "Cache-Control": "private, no-store" } });
}
