-- Keep-alive: the scheduled Cloudflare Worker (workers/keepalive) calls this twice a week so Supabase sees
-- database activity and doesn't pause the free project. Returns only the time; reads no rider data.
create or replace function public.keepalive() returns timestamptz language sql stable as $$ select now() $$;
revoke all on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;
