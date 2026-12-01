import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// O PWA (vite-plugin-pwa) será configurado na Etapa 6.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true },
});
