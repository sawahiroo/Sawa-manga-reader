// Dedicated Vite entry for the installer UI. Builds to installer/dist-ui
// which is then bundled into the Electron `installer-ui.exe` wrapper.
//
// Run with: vite -c vite.installer.config.js  (dev)
//           vite build -c vite.installer.config.js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { desktopCsp } from './scripts/desktop-csp.mjs';
import product from './package.json' with { type: 'json' };

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: path.join(__dirname, 'installer/ui'),
  base: './',
  plugins: [desktopCsp(), react()],
  define: { __SAWA_VERSION__: JSON.stringify(product.version) },
  build: {
    outDir: path.join(__dirname, 'installer/dist-ui'),
    emptyOutDir: true,
    sourcemap: false,
    target: 'chrome120',
    rollupOptions: {
      input: path.join(__dirname, 'installer/ui/index.html'),
    },
  },
  server: {
    port: 5183,
    strictPort: true,
  },
});
