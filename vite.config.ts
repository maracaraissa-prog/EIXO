import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // A atualização só é aplicada quando a usuária confirma (evita
      // recarregar no meio de um registro). Veja src/app/UpdatePrompt.tsx.
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.ico', 'favicon.svg', 'apple-touch-icon-180x180.png', 'logo.svg'],
      manifest: {
        id: '/',
        name: 'EIXO — a central da minha vida',
        short_name: 'EIXO',
        description: 'Central pessoal e privada: finanças, saúde, estudos, memórias e espiritualidade. Seus dados ficam só no seu aparelho.',
        lang: 'pt-BR',
        dir: 'ltr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#F7F3EC',
        theme_color: '#F7F3EC',
        categories: ['productivity', 'lifestyle', 'finance', 'health'],
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Nova despesa', url: '/financas?novo=despesa', icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }] },
          { name: 'Registrar refeição', url: '/saude?novo=refeicao', icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }] },
          { name: 'Escrever no diário', url: '/diario', icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }] },
          { name: 'Agenda', url: '/agenda', icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        // Todo o aplicativo fica disponível offline (não há dados em servidor).
        // (navegadores atuais usam .woff2; o .woff antigo não precisa ficar guardado)
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
      devOptions: { enabled: false },
    }),
  ],
  server: { port: 5173, strictPort: true },
  // A versão de produção local usa a mesma política de segurança da Vercel
  // (vercel.json): o app não pode carregar nada de servidores externos.
  preview: {
    port: 4173,
    strictPort: true,
    headers: {
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    },
  },
});
