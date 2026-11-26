/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite';

/**
 * One project, three pages:
 *   /            the public website   (index.html -> src/site/main.jsx, Bootstrap)
 *   /app/...     the application      (app.html   -> src/main.tsx, Tailwind)
 *   /admin/...   the website admin    (admin.html -> src/site/admin/main.jsx)
 * Production routing lives in vercel.json; this plugin gives the dev and
 * preview servers the same behaviour: /app/* serves app.html, /admin/* serves
 * admin.html, and the old
 * application URLs (sign-in, password links, certificate checks, the student
 * portal) redirect to their /app equivalents, so links already sent by email
 * keep working.
 */
const LEGACY_APP_PATHS = /^\/(login|forgot-password|activate|reset-password|status|verify|portal)(\/[^?]*)?(\?.*)?$/;

function unifiedRouting(): Plugin {
  const handler: Connect.NextHandleFunction = (req, res, next) => {
    const url = req.url ?? '/';
    const legacy = LEGACY_APP_PATHS.exec(url);
    if (legacy) {
      res.statusCode = 308;
      res.setHeader('Location', `/app/${legacy[1]}${legacy[2] ?? ''}${legacy[3] ?? ''}`);
      res.end();
      return;
    }
    const [path = '/', query = ''] = url.split('?');
    const page = /^\/(app|admin)(?:\/|$)/.exec(path)?.[1];
    if (page && !path.slice(1).includes('.')) {
      req.url = `/${page}.html${query ? `?${query}` : ''}`;
    }
    next();
  };
  return {
    name: 'qaroo-unified-routing',
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  // Where the dev server forwards /api requests. 127.0.0.1 rather than
  // "localhost": Node may resolve localhost to IPv6 ::1 first, which misses a
  // server bound to IPv4 loopback and fails with a confusing ECONNREFUSED.
  const apiProxyTarget = env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:5000';

  return {
    plugins: [unifiedRouting(), react(), tailwindcss()],

    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        '@ims/shared': fileURLToPath(new URL('./src/shared/index.ts', import.meta.url)),
      },
    },

    server: {
      port: 5173,
      strictPort: true,
      // Same-origin in development: the browser calls /api on :5173 and Vite
      // forwards it, so cookies work without any cross-site configuration.
      proxy: {
        '/api': {
          target: apiProxyTarget,
          changeOrigin: false,
        },
      },
    },

    preview: {
      port: 4173,
      strictPort: true,
    },

    build: {
      sourcemap: true,
      target: 'es2022',
      emptyOutDir: false,
      // The 3D campus scene (three.js) is one ~540 kB chunk, loaded lazily on
      // the login and home pages only; everything on the startup path stays
      // well under 500 kB.
      chunkSizeWarningLimit: 600,
      rolldownOptions: {
        input: {
          index: fileURLToPath(new URL('./index.html', import.meta.url)),
          app: fileURLToPath(new URL('./app.html', import.meta.url)),
          admin: fileURLToPath(new URL('./admin.html', import.meta.url)),
        },
        output: {
          codeSplitting: {
            groups: [
              { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/, priority: 30 },
              { name: 'motion', test: /node_modules[\\/](motion|motion-dom|motion-utils|framer-motion)[\\/]/, priority: 20 },
              { name: 'ui', test: /node_modules[\\/](radix-ui|@radix-ui|@floating-ui|cmdk|sonner|react-remove-scroll|react-remove-scroll-bar|aria-hidden|use-callback-ref|use-sidecar|react-style-singleton|detect-node-es|get-nonce|tslib)[\\/]/, priority: 10 },
              { name: 'data', test: /node_modules[\\/](@tanstack|react-hook-form|@hookform)[\\/]/, priority: 10 },
              // Public website only.
              { name: 'site-ui', test: /node_modules[\\/](react-bootstrap|@restart|bootstrap|@popperjs|dom-helpers|react-transition-group|uncontrollable|@react-aria|prop-types|warning|invariant|classnames)[\\/]/, priority: 15 },
              { name: 'site-effects', test: /node_modules[\\/](gsap|ogl|react-intersection-observer)[\\/]/, priority: 15 },
              // Website analytics, loaded lazily and only when configured.
              { name: 'analytics', test: /node_modules[\\/](@firebase|firebase|idb)[\\/]/, priority: 15 },
            ],
          },
        },
      },
    },

    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}'],
      css: false,
    },
  };
});
