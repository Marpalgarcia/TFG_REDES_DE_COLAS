import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Base relativa para permitir el despliegue estático en Moodle u otros subdirectorios
  base: './',
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
