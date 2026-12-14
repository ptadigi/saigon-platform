import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  server: { allowedHosts: true },
  preview: { allowedHosts: true },
  resolve: {
    alias: [{ find: /^three$/, replacement: 'three/webgpu' }]
  },
  build: {
    chunkSizeWarningLimit: 1200
  }
})
