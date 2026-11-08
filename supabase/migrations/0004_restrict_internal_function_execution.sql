-- Restrict trigger and event-trigger helpers to database-owned execution paths.
-- These functions are invoked by their triggers and are not application RPCs.
-- Public page RPCs and the avatar visibility helper remain separately granted.

begin;

revoke all on function public.handle_new_user()
  from public, anon, authenticated, service_role;

revoke all on function public.rls_auto_enable()
  from public, anon, authenticated, service_role;

revoke all on function public.touch_updated_at()
  from public, anon, authenticated, service_role;

commit;
