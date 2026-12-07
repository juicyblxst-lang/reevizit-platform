# Reevizit Admin Access Setup

This is the deployment handoff for the Stage 6 admin workspace. Never commit secrets or paste them into source files.

## Current infrastructure evidence (7 December 2026)
- Production API service exists on Render: `reevizit-api`, branch `main`, URL `https://reevizit-api.onrender.com`.
- Feature preview API service exists on Render: `reevizit-api-catalogue-preview`, branch `feature/branding-catalogue`, URL `https://reevizit-api-catalogue-preview.onrender.com`.
- Both services use the repository root, Node runtime, `npm install --no-audit --no-fund` build command and `npm run start:api` start command.
- Production Render environment variable names currently include `CORS_ALLOWED_ORIGINS`, `NODE_ENV`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_URL`.
- Preview Render environment variable names additionally include `PAYSTACK_CALLBACK_URL`, `PAYSTACK_MODE` and `PAYSTACK_SECRET_KEY`.
- Only variable names were inspected. Secret values, correctness, expiry and provider account readiness have not been verified.
- The Vercel project exists, but deployment/preview verification is currently blocked by the reported build-rate limit.

## Render API environment
Required server-side values:
- `NODE_ENV=production`
- `SUPABASE_URL`: confirmed Reevizit Supabase project URL.
- `SUPABASE_ANON_KEY`: used by the API's Supabase Auth client for password sign-in and token refresh.
- `SUPABASE_SERVICE_ROLE_KEY`: server-only database access key. Never expose it to the browser.
- `CORS_ALLOWED_ORIGINS`: exact allowed web origin(s), comma-separated as supported by the API.
- `PAYSTACK_SECRET_KEY`: required only for Paystack provider operations.
- `PAYSTACK_CALLBACK_URL`: callback URL used by the checkout flow.
- `PAYSTACK_MODE`: use test mode for sandbox verification; production mode only after explicit launch approval.

The production service currently does not list the Paystack variables above. Do not activate real payments until the owner has supplied legitimate merchant configuration and approved the environment change.

## Vercel web environment
- `REEVIZIT_API_BASE_URL`: server-side base URL of the matching Reevizit API service, without a trailing slash. The Next.js rewrite proxies same-origin `/api/v1/*` requests to this service.
- Confirm the production value targets the production API and the feature preview value targets the feature API. Vercel access is currently rate-limited; verify when available.

## Create the first administrator
1. Use Authentication → Users in the confirmed Reevizit Supabase project.
2. Invite/create the owner's account using a real owner-controlled email address. Do not create a fabricated user or password.
3. Set trusted app metadata `role=admin` (or `roles` containing `admin`). Never use user-editable metadata for authorization.
4. Require a strong unique password and enable MFA when supported.
5. Verify sign-in at `/admin`; a user without the trusted admin claim must receive 403 and no admin session cookie.

## Security notes
- The API verifies the Supabase user through Auth on admin session checks and trusts only `app_metadata`.
- Session cookies are HttpOnly; production cookies are Secure and SameSite=None for the separate Vercel/Render origins.
- Mutating admin requests require an exact allowlisted Origin and JSON content type.
- Service-role credentials remain server-only.
- Reevizit operational tables use RLS and the service-role-only access model. Do not create broad public policies to silence advisor warnings.
- Rotate any service-role key immediately if exposed. Never log it or include it in client builds.

## Still pending
- [ ] Verify secret values/configuration in Render without exposing them in chat.
- [x] Verified Vercel feature-branch preview variable is scoped to `feature/branding-catalogue` and points to `https://reevizit-api-catalogue-preview.onrender.com`.
- [ ] Production `REEVIZIT_API_BASE_URL` exists but is encrypted; its actual destination could not be verified without revealing/decrypting its value. Confirm in Vercel project settings that it points to `https://reevizit-api.onrender.com`.
- [ ] Create the first real administrator and assign trusted app metadata.
- [ ] End-to-end sign-in, refresh, logout, inquiry, catalogue and protected admin operation tests.
- [ ] Verify rate limiting and security behavior against the deployed services.
