import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(({ mode }) => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      dedupe: ['three', 'react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, './src'),
        'three': path.resolve(__dirname, './node_modules/three'),
      },
    },
    optimizeDeps: {
      include: ['three', '@react-three/fiber'],
    },
    define: {
      'process.env.NEXT_PUBLIC_BASE_PATH': JSON.stringify(process.env.NEXT_PUBLIC_BASE_PATH || ''),
      'process.env.NEXT_PUBLIC_DEPLOYMENT_MODE': JSON.stringify(process.env.NEXT_PUBLIC_DEPLOYMENT_MODE || 'self-hosted'),
      'process.env.NEXT_PUBLIC_EXPERIMENTS': JSON.stringify(process.env.NEXT_PUBLIC_EXPERIMENTS ?? (mode === 'production' ? '0' : '1')),
      'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV || mode),
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      allowedHosts: true as const,
      strictPort: true,
      headers: {
        'Cache-Control': 'no-store',
      },
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    build: {
      chunkSizeWarningLimit: 1200,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('three') || id.includes('@react-three')) {
                return 'vendor-three';
              }
              if (id.includes('pixi.js') || id.includes('pixi-filters')) {
                return 'vendor-pixi';
              }
              if (id.includes('jszip') || id.includes('gifenc') || id.includes('mediabunny') || id.includes('sucrase')) {
                return 'vendor-export';
              }
              if (id.includes('lucide-react')) {
                return 'vendor-icons';
              }
              if (id.includes('motion') || id.includes('@dnd-kit') || id.includes('zustand')) {
                return 'vendor-ui';
              }
            }
          },
        },
      },
    },
  };
});
