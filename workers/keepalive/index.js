// TrailLink keep-alive (Cloudflare Worker, runs on a schedule): asks the database for the time through
// the public API twice a week (Mon + Thu) so Supabase sees activity and doesn't pause the free project (it pauses after 7 quiet days).
// Uses only the publishable key, which is public by design. Publish from workers/keepalive: npx wrangler deploy
export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(ping(env));
  },
  // (Not reachable from the web: workers_dev = false. Kept for local testing with wrangler dev.)
  async fetch(_req, env) {
    const ok = await ping(env);
    return new Response(ok ? 'database answered' : 'database did not answer', { status: ok ? 200 : 502 });
  },
};

async function ping(env) {
  // public.keepalive() (supabase/023-keepalive.sql) just returns the database's clock.
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/keepalive`, {
    method: 'POST', headers: { apikey: env.SUPABASE_KEY, 'content-type': 'application/json' }, body: '{}',
  }).catch(() => null);
  console.log(`keep-alive: database ${res?.ok ? 'answered' : `did not answer (${res?.status ?? 'no connection'})`}`);
  return !!res?.ok;
}
