import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// Gera os ícones do aplicativo (PWA) a partir de public/logo.svg.
export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background: '#F7F3EC' } },
    apple: { ...minimal2023Preset.apple, resizeOptions: { background: '#F7F3EC' } },
  },
  images: ['public/logo.svg'],
});
