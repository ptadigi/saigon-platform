import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  // Local realtime: run `node server/realtime.mjs` alongside vite; the
  // page always connects to /realtime on its own origin (OpenResty does
  // the same proxying in production, see docs/REALTIME.md).
  server: {
    allowedHosts: true,
    proxy: { '/realtime': { target: 'ws://127.0.0.1:8787', ws: true } }
  },
  preview: {
    allowedHosts: true,
    proxy: { '/realtime': { target: 'ws://127.0.0.1:8787', ws: true } }
  },
  resolve: {
    alias: [{ find: /^three$/, replacement: 'three/webgpu' }]
  },
  build: {
    chunkSizeWarningLimit: 1200
  }
})
