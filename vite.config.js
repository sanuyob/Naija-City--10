import { defineConfig } from 'vite';

// The standalone PlayCanvas runtime is intentionally kept as a lazy game chunk.
// Bundle analysis enforces a 1,750 KiB maximum game chunk and a 483 KiB gzip ceiling.
// Vite reports its warning size in decimal kB, so keep this display threshold at 1,800 kB.
export default defineConfig(({ command }) => ({
  // Only production builds use the GitHub Pages project-site prefix. Vite
  // development servers used by CI browser smoke tests must stay rooted at '/'.
  base: command === 'build' && process.env.GITHUB_ACTIONS === 'true' ? '/Naija-City--10/' : '/',
  build: {
    chunkSizeWarningLimit: 1800,
    minify: 'terser',
    terserOptions: { compress: { passes: 12, pure_getters: true, toplevel: true, drop_console: true }, mangle: { toplevel: true } }
  }
}));
