import { animusExtract } from '@animus-ui/vite-plugin';
import { defineConfig } from 'vite';

const isSsr = process.env.ANIMUS_SSR === 'true';

export default defineConfig({
  plugins: [
    animusExtract({
      system: './src/ds.ts',
      runtimeImport: '@animus-ui/effect-ui/runtime',
      strict: true,
      verify: true,
      exclude: ['dist', '.test.', '.spec.', 'scripts'],
    }),
  ],
  build: isSsr
    ? {
        ssr: './src/ssr.ts',
        outDir: './dist/server',
        rollupOptions: {
          output: {
            entryFileNames: 'ssr.js',
          },
        },
      }
    : {
        outDir: './dist/client',
      },
});
