import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

const IDLE_COOKIE = "nis_seen";
const IDLE_MS = 30 * 60 * 1000;
const PUBLIC_PATHS = ["/login"];

function csp(nonce: string) {
  const dev = process.env.NODE_ENV !== "production";
  const supa = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const wss = supa.replace(/^https:/, "wss:");
  return [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob: ${supa}`,
    `font-src 'self'`,
    `connect-src 'self' ${supa} ${wss}${dev ? " ws:" : ""}`,
    `frame-src 'none'`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
    dev ? "" : "upgrade-insecure-requests",
  ]
    .filter(Boolean)
    .join("; ");
}

export async function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const policy = csp(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", policy);

  let response = NextResponse.next({ request: { headers: requestHeaders } });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookies) => {
        cookies.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request: { headers: requestHeaders } });
        cookies.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const path = request.nextUrl.pathname;
  const isApi = path.startsWith("/api/");
  const isPublic = PUBLIC_PATHS.includes(path);

  const finish = (res: NextResponse) => {
    res.headers.set("Content-Security-Policy", policy);
    return res;
  };
  const deny = async (reason: string) => {
    if (isApi) return finish(NextResponse.json({ error: "unauthorized" }, { status: 401 }));
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = reason ? `?r=${reason}` : "";
    const res = NextResponse.redirect(url);
    // carry over any cookie changes (e.g. sign-out)
    response.cookies.getAll().forEach((c) => res.cookies.set(c));
    return finish(res);
  };

  // Verifies the JWT (locally with asymmetric keys, otherwise via the Auth server).
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims as { sub?: string; aal?: string } | undefined;

  if (isPublic) {
    response.cookies.delete(IDLE_COOKIE); // fresh login starts a fresh idle window
    return finish(response);
  }
  if (!claims?.sub) return deny("");

  // 30-minute inactivity timeout (the page pings /api/heartbeat while you are active).
  const seen = Number(request.cookies.get(IDLE_COOKIE)?.value ?? "0");
  if (seen && Date.now() - seen > IDLE_MS) {
    await supabase.auth.signOut({ scope: "local" });
    response.cookies.delete(IDLE_COOKIE);
    return deny("timeout");
  }

  // TOTP is mandatory: an aal1 session never reaches a data route.
  if (claims.aal !== "aal2") return deny("mfa");
  const { data: owner } = await supabase.rpc("is_owner");
  if (owner !== true) {
    await supabase.auth.signOut({ scope: "local" });
    return deny("denied");
  }

  response.cookies.set(IDLE_COOKIE, String(Date.now()), { httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: 60 * 60 * 12 });
  return finish(response);
}

export const config = {
  matcher: [{ source: "/((?!_next/static|_next/image|favicon.ico|logo.png|robots.txt).*)" }],
};
