-- Restrict direct execution of shared trigger functions while preserving trigger behavior.
-- Auth's on_auth_user_created trigger continues to invoke handle_new_user as its owner.
ALTER FUNCTION public.handle_new_user() SET search_path = pg_catalog, public;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO service_role;

-- Pin the generic timestamp trigger function's lookup path and remove direct API execution.
ALTER FUNCTION public.set_updated_at() SET search_path = pg_catalog, public;
REVOKE EXECUTE ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_updated_at() TO service_role;
