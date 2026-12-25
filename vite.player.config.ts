import path from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  build: {
    outDir: 'dist/player',
    emptyOutDir: true,
    sourcemap: false,
    lib: {
      entry: path.resolve(__dirname, 'src/engine/player.ts'),
      name: 'Grey0Player',
      formats: ['es'],
      fileName: () => 'grey0-player.es.js',
    },
    rollupOptions: {
      external: ['react', 'react-dom'],
    },
  },
});
