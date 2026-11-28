import { createAppearanceBootstrap } from '@animus-ui/core/bootstrap';
import { animusExtract } from '@animus-ui/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

import { theme } from './src/ds';

// Config-time only: nothing under src/ may import this module, or the
// storage-access snippet ships in the app bundle.
const appearanceBootstrap = createAppearanceBootstrap(theme);

export default defineConfig({
  preview: {
    allowedHosts: ['inhabited-stumpy-luanna.ngrok-free.dev'],
  },
  build: {
    rollupOptions: {
      output: {
        assetFileNames(info) {
          if (
            info.names?.[0]?.endsWith('.css') ||
            info.name?.endsWith('.css')
          ) {
            return 'assets/styles-[hash][extname]';
          }
          return 'assets/[name]-[hash][extname]';
        },
        chunkFileNames: 'assets/[name]-[hash].js',
        entryFileNames: 'assets/[name]-[hash].js',
      },
    },
  },
  plugins: [
    react(),
    animusExtract({
      system: './src/ds.ts',
      appearanceBootstrap,
      verify: true,
      strict: true,
      layers: [
        'reset',
        'anm-global',
        'anm-base',
        'anm-variants',
        'anm-compounds',
        'anm-states',
        'anm-system',
        'anm-custom',
        'overrides',
      ],
    }),
  ],
});
