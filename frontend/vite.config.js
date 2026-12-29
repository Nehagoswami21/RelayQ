import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const quietOfflineProxy = (proxy) => {
  proxy.on('error', (_err, _req, res) => {
    if (res && !res.headersSent) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'offline' }));
    }
  });
};

export default defineConfig({
  base: globalThis.process?.env?.VITE_BASE_PATH || '/',
  plugins: [react()],
  server: {
    proxy: {
      '/api': { target: 'http://127.0.0.1:8000', changeOrigin: true, configure: quietOfflineProxy },
      '/health': { target: 'http://127.0.0.1:8000', changeOrigin: true, configure: quietOfflineProxy },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/tests/setup.js',
    globals: true,
  },
});
