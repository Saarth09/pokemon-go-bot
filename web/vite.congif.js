import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 5173,
    proxy: {
      // forward /api/* to your Express server
      '/api': {
        target: 'http://localhost:5050',
        changeOrigin: true
      },
      '/health': {
        target: 'http://localhost:5050',
        changeOrigin: true
      }
    }
  }
});
