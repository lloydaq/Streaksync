import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // shared/dates.js is the same file the server uses, so both agree on what "today" is.
    alias: { '@shared': path.resolve(here, '../shared') },
  },
  server: {
    port: 5173,
    strictPort: true,
    // The browser only ever talks to localhost:5173. Vite forwards API calls to Express,
    // so cookies are same-origin and there is no CORS to configure.
    proxy: {
      '/api': 'http://localhost:3000',
      '/graphql': 'http://localhost:3000',
    },
  },
});
