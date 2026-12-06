# NIS Activity: Phase 1

Public registration site + private founder dashboard (with AI chat) for the
**National Institute of Siddha**, Tambaram, Chennai. Built by Aarvan Labs.

```
apps/register    public registration site (Next.js)      -> Vercel project "nis-activity-register"
apps/dashboard   private founder dashboard (Next.js)     -> Vercel project "nis-activity-dashboard"
packages/shared  zod schemas, enums, masking helpers (used by both apps)
supabase/        migrations, seeds, tests
scripts/         bundle-sql.ts (one paste-able setup file)
```

## Security model, in one paragraph

The register site's browser never talks to Supabase. Its server route verifies Turnstile,
rate-limits, validates with zod, uploads the photo to `profile-photos/pending/<uuid>.jpg`
and calls `submit_registration()`, all with the **anon** key, which can do nothing else:
it cannot read a single registration or photo. `submit_registration()` additionally needs a
**gate secret** that only the register server knows, so the anon key alone (visible on
the dashboard login page) cannot bypass Turnstile. The dashboard reads everything with the
owner's own session; RLS (`is_owner()`) requires **a row in `owners` and a TOTP-verified
session (aal2)**, so even a stolen password reads nothing. There is **no service-role key**
anywhere. The AI only receives counts; people lists go straight from the server to the
screen.

## 1. One-time setup (about 20 minutes)

Prerequisites: Node.js 22.18+ (24 LTS tested), npm. Commands below are PowerShell.

```powershell
cd "D:\NIS activity"
npm install
```

### 1a. Supabase

1. Create a project at supabase.com, region **Mumbai (ap-south-1)**.
2. **Authentication → Sign In / Providers → Email:** turn **off** "Allow new users to sign up".
3. **Authentication → Multi-Factor:** make sure **TOTP** is enabled (it is by default).
4. Build the setup SQL and run it in **SQL Editor** (paste the whole file, Run):
   ```powershell
   npm run db:bundle
   ```
   This writes `supabase/dist/setup.sql` = migrations `0001`–`0006` + all states/districts.
5. Set the gate secret (generate one, keep it for step 1c):
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
   ```
   then in SQL Editor:
   ```sql
   insert into private.app_config (key, value)
   values ('register_gate_sha256', encode(extensions.digest('PASTE-SECRET-HERE', 'sha256'), 'hex'))
   on conflict (key) do update set value = excluded.value;
   ```
6. Create your owner account: **Authentication → Users → Add user** (email + strong password,
   tick "auto confirm"). Copy its **User UID**, then:
   ```sql
   insert into public.owners (user_id) values ('PASTE-USER-UID');
   ```
   **Log in to the dashboard straight away** and scan the TOTP QR code: until TOTP is set up,
   whoever has the password could enrol their own authenticator.
7. Demo data (800 rows, `is_demo = true`):
   ```powershell
   npm run seed:demo
   ```
   then paste `supabase/dist/demo_data.sql` into SQL Editor and run it.
   **Before the real launch** run `supabase/seed/purge_demo.sql`.

### 1b. Cloudflare Turnstile

dash.cloudflare.com → Turnstile → Add widget. Hostnames: your register domain (and
`localhost` for testing). Copy the site key and secret key. For local dev, `.env.example`
contains Cloudflare's official always-pass test keys.

### 1c. Environment variables

Copy each `.env.example` to `.env.local` in the same folder and fill it in. `.env*` files are
git-ignored.

| App | Variable | Notes |
|---|---|---|
| register | `SUPABASE_URL`, `SUPABASE_ANON_KEY` | **server-only** (deliberately *not* `NEXT_PUBLIC_`, so they never reach the browser) |
| register | `REGISTER_GATE_SECRET` | the secret from step 1a.5 |
| register | `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Cloudflare |
| register | `RATE_LIMIT_MAX` | optional, default 5 per IP per 10 min |
| dashboard | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | needed in the browser for login + Realtime |
| dashboard | `GROQ_API_KEY`, `GROQ_MODEL` | server-only; any current Groq model with tool calling (tested: `openai/gpt-oss-120b`; Groq retires models, so check console.groq.com/docs/models if chat says the model does not exist) |
| dashboard | `NEXT_PUBLIC_REGISTER_URL` | used by the `/qr` page |

## 2. Run locally

```powershell
npm run dev              # both apps together (Ctrl+C stops both)
npm run dev:register     # only the register site  -> http://localhost:3000
npm run dev:dashboard    # only the dashboard      -> http://localhost:3001
```

Create both `.env.local` files (step 1c) first, or the apps start but cannot reach Supabase.

## 3. Tests

```powershell
npm test                 # zod schemas, masking, EXIF stripping, rate limit, place matching, CSV injection
npm run test:db          # all migrations on an in-memory Postgres: RLS, gate, MFA gating, storage, audit, demo data
npm run test:security    # LIVE test against your Supabase with the anon key only (needs supabase/tests/.env)
```

`supabase/tests/.env` for the live test:
```
SUPABASE_URL=https://YOUR-PROJECT.supabase.co
SUPABASE_ANON_KEY=...
```

## 4. Deploy to Vercel (two projects, one repo)

For each app: Vercel → Add New → Project → import the repo, then

| Setting | register | dashboard |
|---|---|---|
| Project name | `nis-activity-register` | `nis-activity-dashboard` |
| Root Directory | `apps/register` | `apps/dashboard` |
| Framework | Next.js (auto) | Next.js (auto) |
| Function region | **Mumbai (bom1)** | **Mumbai (bom1)** |
| Env vars | as table above | as table above |

Settings → Functions → Region: `bom1`, so personal data is processed in India.
Leave "Include files outside the root directory" on (npm workspaces need `packages/shared`).
After the first deploy, set `NEXT_PUBLIC_REGISTER_URL` on the dashboard to the register URL
and add the register domain to the Turnstile widget's hostnames.
Optionally protect the dashboard further with Vercel's Deployment Protection / an IP allow-list.

## 5. Security checklist

| Item | Status |
|---|---|
| RLS on every table; anon cannot SELECT registrations | ✅ `test:db` + `test:security` |
| No service-role key in either app or in git | ✅ none exists; `.env*` ignored |
| Turnstile verified server-side; rate limit | ✅ (limit is in-memory per instance; see below) |
| Zod on client and server; DB function re-validates | ✅ |
| Dashboard: owner + TOTP; proxy blocks every route; RLS also requires aal2 | ✅ |
| Security headers: nonce CSP, HSTS, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy | ✅ both apps |
| No personal data in URLs, logs or errors | ✅ photo paths are random UUIDs; logs contain codes only |
| AI never receives personal rows | ✅ `lib/ai/tools.ts` returns metadata only for lists |
| Audit log for logins, logouts, AI queries, exports, cleanup; append-only even for admins | ✅ trigger-enforced |
| Presentation mode on by default (masks + blur) | ✅ resets to ON on every page load |
| Photo bucket private; anon upload to `pending/` only, no list/download | ✅ `test:db` + `test:security` |
| Photos have no EXIF/GPS | ✅ canvas re-encode in browser + server strips APP1–15/COM (`npm test`) |
| Signed photo URLs expire in 5 min; photos never sent to AI | ✅ |
| Under-18 blocked in UI, API and DB | ✅ |
| CSV exports neutralise formula injection | ✅ |
| `npm audit`: no high/critical | ✅ 0 vulnerabilities at build time |

## 6. Known limits / later upgrades

- **Rate limit** is in-memory per serverless instance. Upgrade to a shared store (e.g. Upstash
  Redis) before large events. Many people on one Wi-Fi/CGNAT share an IP: raise
  `RATE_LIMIT_MAX` for registration drives at a venue.
- **Under-18:** blocked in Phase 1 (DPDP Act needs verifiable parental consent). Revisit with
  a guardian-consent flow; see comments in `packages/shared/src/constants.ts` and `0001_schema.sql`.
- **District lists** outside Tamil Nadu are best-effort; verify against lgdirectory.gov.in.
- **Privacy notice** has a contact placeholder (`components/PrivacyNotice.tsx`): add NIS's data contact.
- Orphaned photo uploads (abandoned forms) are removed with the dashboard footer button
  "Clean up orphaned photo uploads" (only objects > 24 h old and unlinked).
