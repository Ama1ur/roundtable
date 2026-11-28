import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { codexBridge } from './server/codex-bridge.js';

export default defineConfig({
  plugins: [react(), codexBridge()],
  server: { host: '127.0.0.1', port: 5183, strictPort: true, cors: false },
});
