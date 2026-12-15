/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'fs'
import path from 'path'
import { buildServiceWorkerSource } from './src/pwa/serviceWorkerSource'

// Vitest must always run in test mode. Some callers (for example Atomic Agent's shell) export
// NODE_ENV=production, which makes Vite treat node builtins in tests as browser externals and
// breaks suites such as pwa.test.ts with "No such built-in module: node:".
if (process.env.VITEST) {
  process.env.NODE_ENV = 'test';
}

const buildVersion = new Date().getTime().toString();

function generateVersionPlugin() {
  return {
    name: 'generate-version-json',
    apply: 'build' as const,
    buildStart() {
      const publicDir = path.resolve('public');
      if (!fs.existsSync(publicDir)) {
        fs.mkdirSync(publicDir, { recursive: true });
      }
      fs.writeFileSync(
        path.join(publicDir, 'version.json'),
        JSON.stringify({ version: buildVersion })
      );
    }
  }
}

function listFilesRecursive(dir: string, prefix: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listFilesRecursive(abs, `${prefix}/${entry.name}`));
    } else {
      out.push(`${prefix}/${entry.name}`);
    }
  }
  return out;
}

function generateSwPlugin() {
  return {
    name: 'generate-service-worker',
    apply: 'build' as const,
    closeBundle() {
      const distDir = path.resolve('dist');
      const rootFiles = fs.readdirSync(distDir, { withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => `/${entry.name}`)
        .filter((p) => !['/sw.js', '/version.json'].includes(p) && !p.endsWith('.map'));
      const coreAssets = ['/', ...rootFiles, ...listFilesRecursive(path.join(distDir, 'assets'), '/assets')];
      const detailAssets = listFilesRecursive(path.join(distDir, 'data', 'details'), '/data/details')
        .filter((p) => p.endsWith('.json'));
      fs.writeFileSync(
        path.join(distDir, 'sw.js'),
        buildServiceWorkerSource({ version: buildVersion, coreAssets, detailAssets }),
      );
    }
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), generateVersionPlugin(), generateSwPlugin()],
  define: {
    __BUILD_VERSION__: JSON.stringify(buildVersion),
  },
  test: {
    env: { NODE_ENV: 'test' },
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
  },
})
