// Update the keep-alive worker on Cloudflare (it pings the database in web/src/config.ts so Supabase doesn't pause it).
// The app itself is published by GitHub: a push to main runs .github/workflows/web.yml.
// Needs a one-time `npx wrangler login` (from web/) in the browser. Prints no secrets.
//   node scripts/publish.mjs
import { spawnSync } from 'node:child_process';
import { project } from './secret.mjs';

const run = (cmd, args, cwd) => {
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: true });
  if (r.status !== 0) { console.error(`Stopped: ${cmd} ${args[0]} failed`); process.exit(1); }
};
const web = new URL('../web/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const worker = new URL('../workers/keepalive/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

const { url, key } = await project(); // both public: the database address and its publishable key
run(`"${web}node_modules/.bin/wrangler"`, ['deploy', '--var', `SUPABASE_URL:${url}`, '--var', `SUPABASE_KEY:${key}`], worker);
console.log('Keep-alive worker updated.');
