import { defineConfig } from 'vite';

// Cross-origin isolation enables multi-threaded WASM when WebGPU is unavailable.
const headers = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

export default defineConfig({
  base: './',
  server: { port: 5199, strictPort: true, headers },
  preview: { port: 5198, strictPort: true, headers },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['onnxruntime-web'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 2500, rollupOptions: { input: ['index.html'] } },
});
