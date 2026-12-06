import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Server-only anon client. The register site never sends Supabase keys to the browser,
// and the anon role can do exactly two things: insert into profile-photos/pending/ and
// call submit_registration(). It cannot read a single registration.
let client: SupabaseClient | null = null;

export function supabaseAnon(): SupabaseClient {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL / SUPABASE_ANON_KEY missing");
  client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}

export type Place = { id: number; name: string; name_ta: string | null };
export type District = Place & { state_id: number };

/** Public reference data (states + districts), cached for a day. */
export async function loadPlaces(): Promise<{ states: Place[]; districts: District[] } | null> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  try {
    const [s, d] = await Promise.all([
      fetch(`${url}/rest/v1/states?select=id,name,name_ta&order=name`, { headers, next: { revalidate: 86400 } }),
      fetch(`${url}/rest/v1/districts?select=id,state_id,name,name_ta&order=name&limit=2000`, { headers, next: { revalidate: 86400 } }),
    ]);
    if (!s.ok || !d.ok) return null;
    return { states: (await s.json()) as Place[], districts: (await d.json()) as District[] };
  } catch {
    return null;
  }
}
