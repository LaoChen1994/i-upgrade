import { defineConfig, type Plugin } from 'vite';

/**
 * Converts Vite's emitted main stylesheet link into a non-blocking stylesheet
 * so the inline brand splash in index.html paints immediately on the first HTML
 * packet (<100ms even on 4G) without waiting for the 100KB HUD CSS file.
 */
function nonBlockingCssPlugin(): Plugin {
  return {
    name: 'non-blocking-main-css',
    enforce: 'post',
    transformIndexHtml(html) {
      return html.replace(
        /<link rel="stylesheet"([^>]*?)href="([^"]+\.css)"([^>]*?)>/g,
        '<link rel="stylesheet"$1href="$2"$3 media="print" onload="this.media=\'all\';this.dataset.ready=\'1\'"><noscript><link rel="stylesheet"$1href="$2"$3></noscript>'
      );
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [nonBlockingCssPlugin()],
  server: {
    port: 5173,
    strictPort: false,
    host: '127.0.0.1',
  },
  preview: {
    port: 4173,
    strictPort: false,
    host: '127.0.0.1',
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three/examples/jsm')) {
            return 'three-extras';
          }
          if (id.includes('node_modules/three')) {
            return 'three';
          }
          if (id.includes('/src/data/')) {
            return 'game-data';
          }
          if (id.includes('/src/ui/') && !id.includes('/src/ui/modals.ts')) {
            return 'ui-core';
          }
          return undefined;
        },
      },
    },
  },
});
