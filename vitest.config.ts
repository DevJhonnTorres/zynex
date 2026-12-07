import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'node:path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname),
      // `server-only` lanza fuera de un bundle de servidor de Next; en tests es un módulo vacío.
      'server-only': path.resolve(__dirname, 'vitest.server-only.ts'),
    },
  },
  test: { environment: 'jsdom', globals: true, setupFiles: ['./vitest.setup.ts'] },
})
