"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

/** Browser client bound to the owner's session cookies. RLS decides what it can read. */
export function supabaseBrowser(): SupabaseClient {
  if (!client) client = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  return client;
}

/** Append-only audit entry (RLS: owner + aal2 only). Never put personal data in details. */
export async function audit(action: string, details: Record<string, unknown> = {}) {
  try {
    await supabaseBrowser().from("audit_log").insert({ action, details });
  } catch {
    /* auditing must never break the UI */
  }
}
