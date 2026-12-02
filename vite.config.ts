import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Política de seguridad de contenidos (CSP) como <meta>: GitHub Pages no permite cabeceras propias.
 * Solo en la compilación (en desarrollo Vite inyecta scripts en línea).
 */
function csp(apiUrl: string): Plugin {
  const api = /^https?:\/\//.test(apiUrl) ? new URL(apiUrl).origin : ''; // una ruta relativa ya es 'self'
  const policy = [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${api}`,
    "font-src 'self'",
    `connect-src 'self' ${api}`,
    "worker-src 'self' blob:",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ]
    .map((d) => d.trim())
    .join('; ');
  return {
    name: 'csp-meta',
    apply: 'build',
    transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head' }],
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const base = env.VITE_BASE_PATH || '/';
  return {
    base: base.endsWith('/') ? base : `${base}/`,
    plugins: [react(), tailwindcss(), csp(env.VITE_API_URL ?? '')],
    server: {
      host: true,
      // En desarrollo, /api va a la API local (ms-secretaria-api).
      proxy: { '/api': { target: env.VITE_DEV_API_PROXY || 'http://localhost:8090', changeOrigin: false } },
    },
    build: { target: ['es2020', 'safari15'], chunkSizeWarningLimit: 1500 },
  };
});
