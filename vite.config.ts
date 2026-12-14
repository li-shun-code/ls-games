import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

const pkg = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf-8')
) as { version: string };

const APP_VERSION = pkg.version || '1.0.0';
const BUILD_TIME = new Date();
const BUILD_ID = [
  BUILD_TIME.getFullYear(),
  String(BUILD_TIME.getMonth() + 1).padStart(2, '0'),
  String(BUILD_TIME.getDate()).padStart(2, '0'),
  String(BUILD_TIME.getHours()).padStart(2, '0'),
  String(BUILD_TIME.getMinutes()).padStart(2, '0'),
  String(BUILD_TIME.getSeconds()).padStart(2, '0'),
].join('');

function versionManifestPlugin(): Plugin {
  const payload = JSON.stringify(
    {
      version: APP_VERSION,
      buildId: BUILD_ID,
      builtAt: BUILD_TIME.toISOString(),
    },
    null,
    2
  );

  return {
    name: 'yijing-version-manifest',
    configureServer(server) {
      server.middlewares.use('/version.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(payload);
      });
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: payload,
      });
    },
    transformIndexHtml(html) {
      return html.replace(
        '</head>',
        `    <meta name="app-version" content="v${APP_VERSION}-${BUILD_ID}" />\n  </head>`
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), versionManifestPlugin()],
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
    __BUILD_ID__: JSON.stringify(BUILD_ID),
  },
  server: {
    port: 5173,
    open: false,
  },
});
