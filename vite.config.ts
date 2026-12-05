import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('world-atlas/countries-50m')) {
            return 'atlas-countries';
          }
          if (id.includes('world-atlas/land-50m') || id.includes('borders1938.json')) {
            return 'atlas-land';
          }
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/d3-') || id.includes('node_modules/topojson-client')) {
            return 'vendor-d3';
          }
          if (id.includes('node_modules/lucide-react')) {
            return 'vendor-icons';
          }
          if (id.includes('/src/data/')) {
            return 'data-history';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    headers: SECURITY_HEADERS,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    headers: SECURITY_HEADERS,
  },
});
