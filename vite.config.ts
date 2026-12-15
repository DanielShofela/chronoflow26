import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      filename: 'service-worker.js',
      includeAssets: [
        'favicon-32x32.png',
        'apple-touch-icon.png',
        'icon-192x192.png',
        'icon-512x512.png',
        'pwa-maskable-512x512.png',
        'assets/aistudio/chronoflow_icone_application_d4eda55f.png',
        'assets/aistudio/chronoflow_logo_principal.fondclaire_bd54e34a.png',
        'assets/aistudio/chronoflow_logo_principal.fondsombre_d3a9c54a.png',
      ],
      workbox: {
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
      },
      devOptions: {
        enabled: true,
      },
      manifest: {
        id: '/',
        lang: 'fr',
        name: 'ChronoFlow',
        short_name: 'ChronoFlow',
        description:
          'Application de gestion et de planification du temps autour d’une horloge interactive de 24 heures.',
        theme_color: '#031B50',
        background_color: '#031B50',
        display: 'standalone',
        scope: '/',
        start_url: '/',
        icons: [
          {
            src: '/icon-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          firebase: ['firebase/app', 'firebase/auth', 'firebase/firestore'],
          charts: ['recharts'],
          motion: ['framer-motion'],
          emoji: ['emoji-picker-react'],
        },
      },
    },
  },
});