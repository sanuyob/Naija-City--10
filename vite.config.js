import { defineConfig } from 'vite';

// The standalone PlayCanvas runtime is intentionally kept as a lazy game chunk.
// Bundle analysis enforces a 1,750 KiB maximum game chunk and a 480 KiB gzip ceiling.
// Vite reports its warning size in decimal kB, so keep this display threshold at 1,800 kB.
export default defineConfig({
  // GitHub Pages serves project sites beneath /<repository>/.
  base: process.env.GITHUB_ACTIONS ? '/Naija-City--10/' : '/',
  build: {
    chunkSizeWarningLimit: 1800,
    minify: 'terser',
    terserOptions: { compress: { passes: 12, pure_getters: true, toplevel: true, drop_console: true }, mangle: { toplevel: true } },
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/playcanvas/')) return 'playcanvas-runtime';
          if (id.includes('/node_modules/meshoptimizer/')) return 'meshoptimizer-runtime';
        }
      }
    }
  }
});
