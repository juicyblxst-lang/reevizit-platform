# Reevizit Admin Access Setup

This is the required deployment handoff for the Stage 6 admin workspace. Never commit secrets or paste them into source files.

## Render API environment
Set these values on the dedicated Reevizit API service (not another app's service):

- `NODE_ENV=production`
- `SUPABASE_URL`: the confirmed Reevizit Supabase project URL.
- `SUPABASE_ANON_KEY`: the project's legacy anon key (or update the API auth client to use the current publishable key format first).
- `SUPABASE_SERVICE_ROLE_KEY`: the legacy service_role JWT key. Keep server-only. Never prefix with `NEXT_PUBLIC_`.
- `CORS_ALLOWED_ORIGINS`: the exact production Vercel origin, with no trailing slash.

The API is not yet deployed as a Reevizit service. Do not put these values on unrelated Render services.

## Vercel web environment
Set:

- `REEVIZIT_API_BASE_URL`: the base URL of the dedicated Reevizit API service, with no trailing slash. Next.js uses this server-side value for its same-origin `/api/v1/*` rewrite; it is not exposed to browser JavaScript.

The public and admin interfaces use the same-origin `/api/v1/*` proxy. Configure this value before building the Vercel deployment.

## Create the first administrator
1. In the confirmed Reevizit Supabase project, open Authentication → Users.
2. Invite or create the owner's administrator account using a real owner-controlled email address. Do not create a fabricated user or password.
3. In that user's trusted app metadata, set `role` to `admin` (or `roles` to an array containing `admin`). Do not set this in user metadata.
4. Require a strong unique password and enable MFA when the account and plan support it.
5. Verify the account can sign in at `/admin`. A signed-in user without the trusted admin claim must receive 403 and no admin session cookie.

## Security notes
- The API verifies the Supabase user through Auth on every admin session check and trusts only `app_metadata`.
- Session cookies are HttpOnly; production cookies are Secure and SameSite=None for the separate Vercel/Render origins.
- Mutating admin requests require an exact allowlisted Origin and JSON content type.
- Admin database reads/writes use the server-only service role key. Public clients never receive it.
- The six Reevizit tables have RLS enabled and no anon/authenticated grants or policies. This is intentional: all access is through the verified server API using service-role credentials.
- Rotate the service role key immediately if it is ever exposed. Never log it or include it in client builds.

## Still pending
- Dedicated Reevizit Render API service and Vercel environment configuration.
- Real administrator account creation and trusted app metadata assignment.
- End-to-end sign-in, session refresh, logout, inquiry list/detail and mutation verification.
- Rate-limit verification and security review after deployment.
