// Cloudflare Pages Function: serves the trail data (/trails/...) from the R2 bucket "traillink-trails".
// Same address as the app, so the service worker and offline downloads treat tiles exactly as before.
interface Env { TRAILS: { get(key: string): Promise<{ body: ReadableStream; httpEtag: string } | null> } }

const TYPES: Record<string, string> = { pbf: 'application/x-protobuf', json: 'application/json', geojson: 'application/geo+json' };

export const onRequestGet = async ({ request, env }: { request: Request; env: Env }): Promise<Response> => {
  const key = new URL(request.url).pathname.replace(/^\/trails\//, '');
  if (!key || key.includes('..')) return new Response('Not found', { status: 404 });
  const obj = await env.TRAILS.get(key);
  if (!obj) return new Response('Not found', { status: 404, headers: { 'cache-control': 'public, max-age=3600' } });
  const ext = key.split('.').pop() ?? '';
  return new Response(obj.body, {
    headers: {
      'content-type': TYPES[ext] ?? 'application/octet-stream',
      etag: obj.httpEtag,
      // Tiles change weekly at most; the list files (meta, names, parks) are checked more often.
      'cache-control': ext === 'pbf' ? 'public, max-age=86400' : 'public, max-age=3600',
    },
  });
};
