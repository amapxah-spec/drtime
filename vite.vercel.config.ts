import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vercel hosts the DrTime frontend. API requests are proxied to the
// existing Cloudflare Worker by vercel.json.
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true,
  },
});
