import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Server client acting as the logged-in owner (cookie session). Never a service key. */
export async function supabaseServer(): Promise<SupabaseClient> {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          /* called from a Server Component: the proxy refreshes cookies */
        }
      },
    },
  });
}

/** Re-checks owner + TOTP inside every API route (defence in depth on top of proxy.ts). */
export async function requireOwner(): Promise<{ supabase: SupabaseClient; userId: string } | null> {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims as { sub?: string; aal?: string } | undefined;
  if (!claims?.sub || claims.aal !== "aal2") return null;
  const { data: owner } = await supabase.rpc("is_owner");
  if (owner !== true) return null;
  return { supabase, userId: claims.sub };
}
