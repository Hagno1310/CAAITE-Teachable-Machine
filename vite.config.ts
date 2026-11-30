/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// NFR-SEC-001/002: offline app, no remote code or connections. Injected only into the production build,
// because Vite dev needs inline scripts and a websocket. blob:/data: are needed for TF.js and camera frames.
const CSP = [
  "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:", "media-src 'self' blob: mediastream:", "font-src 'self' data:",
  "connect-src 'self' data: blob:", "worker-src 'self' blob:", "object-src 'none'", "base-uri 'none'", "form-action 'none'",
].join('; ');
const cspPlugin = (): Plugin => ({
  name: 'csp',
  apply: 'build',
  transformIndexHtml: (html) => html.replace('<head>', `<head>
    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
});

export default defineConfig({
  // Relative base: the bundle is loaded from file:// (Electron) and from the Capacitor WebView.
  base: './',
  plugins: [react(), tailwindcss(), cspPlugin()],
  define: { __APP_VERSION__: JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version) },
  // TF.js trains real models on the CPU backend; with every file in parallel, 5 s is too tight for the heavier ones.
  test: { include: ['src/**/*.test.ts'], environment: 'node', testTimeout: 30_000 },
});
