// Uploads the trail data built by data/build-local.mjs (data/out/tiles) to the Cloudflare R2 bucket
// "traillink-trails". Only changed files are sent, and files no longer in the build are removed.
// Asks for the R2 access key ID and secret in the terminal (hidden, kept in memory only) unless
// R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY are set. Make them in Cloudflare: R2 > Manage API tokens >
// Create API token, "Object Read & Write" for this bucket only. Prints counts only.
//   node scripts/upload-trails.mjs [--dry-run]
import { createHash, createHmac } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { askSecret } from './secret.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIR = `${ROOT}data/out/tiles`;
const BUCKET = 'traillink-trails';
// The Cloudflare account number (not secret) is kept with the keep-alive worker; Pages' settings file can't hold it.
const ACCOUNT = readFileSync(`${ROOT}workers/keepalive/wrangler.toml`, 'utf8').match(/account_id\s*=\s*"([0-9a-f]{32})"/)?.[1];
if (!ACCOUNT) { console.error('No account_id in workers/keepalive/wrangler.toml'); process.exit(1); }
const DRY = process.argv.includes('--dry-run');
const KEY_ID = await askSecret('R2_ACCESS_KEY_ID', 'R2 Access Key ID (hidden): ');
const SECRET = await askSecret('R2_SECRET_ACCESS_KEY', 'R2 Secret Access Key (hidden): ');
const HOST = `${ACCOUNT}.r2.cloudflarestorage.com`;

// ------------------------------------------------------------------ S3 request signing (AWS Signature v4)
const sha = s => createHash('sha256').update(s).digest('hex');
const hmac = (k, s) => createHmac('sha256', k).update(s).digest();
const enc = s => encodeURIComponent(s).replace(/[!'()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
async function s3(method, key = '', query = {}, body, headers = {}) {
  const now = new Date().toISOString().replace(/[-:]|\.\d{3}/g, ''); const day = now.slice(0, 8);
  const path = `/${BUCKET}${key ? '/' + key.split('/').map(enc).join('/') : ''}`;
  const qs = Object.keys(query).sort().map(k => `${enc(k)}=${enc(query[k])}`).join('&');
  const h = { host: HOST, 'x-amz-date': now, 'x-amz-content-sha256': 'UNSIGNED-PAYLOAD', ...headers };
  const names = Object.keys(h).map(k => k.toLowerCase()).sort();
  const canon = [method, path, qs, names.map(k => `${k}:${String(h[Object.keys(h).find(x => x.toLowerCase() === k)]).trim()}\n`).join(''), names.join(';'), 'UNSIGNED-PAYLOAD'].join('\n');
  const scope = `${day}/auto/s3/aws4_request`;
  const toSign = ['AWS4-HMAC-SHA256', now, scope, sha(canon)].join('\n');
  const kSign = hmac(hmac(hmac(hmac(`AWS4${SECRET}`, day), 'auto'), 's3'), 'aws4_request');
  const auth = `AWS4-HMAC-SHA256 Credential=${KEY_ID}/${scope}, SignedHeaders=${names.join(';')}, Signature=${createHmac('sha256', kSign).update(toSign).digest('hex')}`;
  for (let i = 1; ; i++) {
    const res = await fetch(`https://${HOST}${path}${qs ? '?' + qs : ''}`, { method, headers: { ...h, authorization: auth }, body }).catch(e => ({ ok: false, status: 0, text: async () => e.message }));
    if (res.ok || (res.status && res.status < 500) || i >= 4) return res;
    await new Promise(r => setTimeout(r, 1000 * i));
  }
}

// ------------------------------------------------------------------ what's there now
const remote = new Map(); // key -> etag (md5 for normal uploads)
let token;
do {
  const res = await s3('GET', '', { 'list-type': '2', 'max-keys': '1000', ...(token ? { 'continuation-token': token } : {}) });
  const xml = await res.text();
  if (!res.ok) { console.error(`Could not read the bucket: HTTP ${res.status} ${(xml.match(/<Code>([^<]+)/)?.[1] ?? '')}`); process.exit(1); }
  for (const m of xml.matchAll(/<Contents>[\s\S]*?<Key>([^<]+)<\/Key>[\s\S]*?<ETag>"?([^<"]+)"?<\/ETag>[\s\S]*?<\/Contents>/g)) remote.set(m[1].replace(/&amp;/g, '&'), m[2].replace(/&quot;/g, ''));
  token = xml.match(/<NextContinuationToken>([^<]+)/)?.[1];
} while (token);

// ------------------------------------------------------------------ what the build made
const local = [];
const walk = (d, pre) => { for (const e of readdirSync(d, { withFileTypes: true })) { const k = pre ? `${pre}/${e.name}` : e.name; if (e.isDirectory()) walk(`${d}/${e.name}`, k); else local.push(k); } };
walk(DIR, '');
if (!local.some(k => k === 'meta.json')) { console.error('No finished build in data/out/tiles (run node data/build-local.mjs first)'); process.exit(1); }
const TYPES = { pbf: 'application/x-protobuf', json: 'application/json', geojson: 'application/geo+json', tsv: 'text/tab-separated-values' };
const todo = [];
for (const k of local) {
  const body = readFileSync(`${DIR}/${k}`);
  if (remote.get(k) !== createHash('md5').update(body).digest('hex')) todo.push([k, body]);
}
// Tiles first, the list files (meta.json etc.) last, so phones never see a list pointing at tiles not yet there.
todo.sort((a, b) => (a[0].endsWith('.pbf') ? 0 : 1) - (b[0].endsWith('.pbf') ? 0 : 1));
const localSet = new Set(local);
const stale = [...remote.keys()].filter(k => !localSet.has(k));
console.log(`Bucket has ${remote.size.toLocaleString()} files; build has ${local.length.toLocaleString()}. To upload: ${todo.length.toLocaleString()}, to remove: ${stale.length.toLocaleString()}.`);
if (DRY) process.exit(0);

let done = 0, failed = 0;
async function pool(items, fn, n = 24) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) await fn(items[i++]); })); }
await pool(todo, async ([k, body]) => {
  const res = await s3('PUT', k, {}, body, { 'content-type': TYPES[k.split('.').pop()] ?? 'application/octet-stream', 'content-length': String(body.length) });
  if (res.ok) done++; else { failed++; if (failed <= 3) console.error(`  upload failed: ${k} HTTP ${res.status}`); }
  if ((done + failed) % 2000 === 0) console.log(`  ${done + failed} / ${todo.length}`);
});
let removed = 0;
await pool(stale, async k => { const res = await s3('DELETE', k); if (res.ok || res.status === 204) removed++; });
console.log(`Uploaded ${done.toLocaleString()}, removed ${removed.toLocaleString()}${failed ? `, FAILED ${failed}` : ''}.`);
process.exit(failed ? 1 : 0);
