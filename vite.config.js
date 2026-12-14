import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { desktopCsp } from './scripts/desktop-csp.mjs';
import product from './package.json' with { type: 'json' };

export default defineConfig({
  plugins: [desktopCsp(), react()],
  define: { __SAWA_VERSION__: JSON.stringify(product.version) },
  base: './',
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true
  }
});
