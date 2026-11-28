/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
// @ts-expect-error módulo JS sin tipos
import { localApi } from './scripts/local-api.mjs';

// En desarrollo, expone /api/status y /api/collect para lanzar la recopilación desde la interfaz.
const localCollector = (): Plugin => ({
  name: 'radar-local-api',
  configureServer(server) {
    server.middlewares.use(localApi);
  },
  configurePreviewServer(server) {
    server.middlewares.use(localApi);
  },
});

export default defineConfig({
  base: './',
  plugins: [react(), localCollector()],
  server: { host: '127.0.0.1', port: 5180, watch: { ignored: ['**/public/data/**'] } },
  preview: { host: '127.0.0.1', port: 4180 },
  test: { environment: 'node' },
});
