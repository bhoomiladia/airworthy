import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Forge Custom UI is served from Atlassian's CDN inside an iframe:
// - base must be relative ('./'),
// - one bundle, no lazy chunks or modulepreload,
// - no `crossorigin` attribute on the script tag.
const stripCrossorigin = (): Plugin => ({
  name: 'strip-crossorigin',
  transformIndexHtml: (html) => html.replace(/ crossorigin/g, ''),
});

export default defineConfig({
  base: './',
  plugins: [react(), stripCrossorigin()],
  build: {
    outDir: 'dist',
    modulePreload: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
