import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

// Served from https://jasoncowart.github.io/TrailLink/ on GitHub Pages. BASE_PATH overrides it.
// `npm run dev:phone` = test server on https over Wi-Fi, so an iPhone allows GPS (Safari blocks location on http).
// Uses the laptop's own test certificate in ~/.traillink-cert (never in the repo) when it's there; the iPhone trusts
// it once its profile is installed. Without it, falls back to a throwaway certificate Safari warns about.
const certDir = join(homedir(), '.traillink-cert');
const ownCert = existsSync(join(certDir, 'server.crt')) && existsSync(join(certDir, 'server.key'));

/** "Send to laptop" (test server only): notes and screenshots from the phone land in ../inbox, which is never committed.
 *  Accepts only text, PNG and JPEG, from this server's own pages, and picks the file names itself. */
const inbox = (): Plugin => ({
  name: 'traillink-inbox', apply: 'serve',
  configureServer(server) {
    const dir = join(server.config.root, '..', 'inbox'), kinds: Record<string, string> = { 'text/plain': 'txt', 'image/png': 'png', 'image/jpeg': 'jpg' };
    server.middlewares.use('/TrailLink/__inbox', (req, res) => {
      const end = (code: number, text: string) => { res.statusCode = code; res.end(text); };
      const ext = kinds[String(req.headers['content-type'] ?? '').split(';')[0]];
      // The extra header can't be sent by other websites (the browser would have to ask first, and this never says yes).
      if (req.method !== 'POST' || req.headers['x-traillink'] !== 'inbox' || !ext) return end(400, 'Not accepted');
      const parts: Buffer[] = []; let size = 0;
      req.on('data', (b: Buffer) => { size += b.length; if (size <= 15e6) parts.push(b); });
      req.on('end', () => {
        if (!size || size > 15e6) return end(413, 'Empty, or bigger than 15 MB');
        mkdirSync(dir, { recursive: true });
        if (readdirSync(dir).length >= 200) return end(507, 'The inbox is full');
        writeFileSync(join(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}.${ext}`), Buffer.concat(parts), { flag: 'wx' });
        end(200, 'Saved');
      });
    });
  },
});

export default defineConfig(({ mode }) => ({
  base: process.env.BASE_PATH ?? '/TrailLink/',
  build: { outDir: 'dist', sourcemap: true, target: 'es2022' },
  server: {
    // The test server has no trail data of its own: borrow the published trails.
    proxy: { '/TrailLink/trails': { target: 'https://jasoncowart.github.io', changeOrigin: true } },
    fs: { allow: ['..'] }, // lets the web app import the shared engine in ../src/core
    ...(mode === 'phone' && ownCert ? { https: { cert: readFileSync(join(certDir, 'server.crt')), key: readFileSync(join(certDir, 'server.key')) } } : {}),
  },
  plugins: [inbox(), ...(mode === 'phone' && !ownCert ? [basicSsl()] : [])],
}));
