import { defineConfig, type Plugin } from 'vite';
import { renderPage } from './src/render.ts';

// The whole page is rendered at build time; the browser script only wires up the benches.
const prerender: Plugin = {
  name: 'prerender',
  transformIndexHtml: (html) => html.replace('<!--app-->', renderPage()),
};

export default defineConfig({
  base: './',
  plugins: [prerender],
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  build: { target: 'es2022', assetsInlineLimit: 0 },
});
