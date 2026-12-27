import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

// Served from https://jasoncowart.github.io/TrailLink/ on GitHub Pages. BASE_PATH overrides it.
// `npm run dev:phone` = test server on https over Wi-Fi, so an iPhone allows GPS (Safari blocks location on http).
// Uses the laptop's own test certificate in ~/.traillink-cert (never in the repo) when it's there; the iPhone trusts
// it once its profile is installed. Without it, falls back to a throwaway certificate Safari warns about.
const certDir = join(homedir(), '.traillink-cert');
const ownCert = existsSync(join(certDir, 'server.crt')) && existsSync(join(certDir, 'server.key'));

export default defineConfig(({ mode }) => ({
  base: process.env.BASE_PATH ?? '/TrailLink/',
  build: { outDir: 'dist', sourcemap: true, target: 'es2022' },
  server: {
    // The test server has no trail data of its own: borrow the published trails.
    proxy: { '/TrailLink/trails': { target: 'https://jasoncowart.github.io', changeOrigin: true } },
    fs: { allow: ['..'] }, // lets the web app import the shared engine in ../src/core
    ...(mode === 'phone' && ownCert ? { https: { cert: readFileSync(join(certDir, 'server.crt')), key: readFileSync(join(certDir, 'server.key')) } } : {}),
  },
  plugins: mode === 'phone' && !ownCert ? [basicSsl()] : [],
}));
