import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Site utilisateur GitHub Pages (carbulis.github.io) : servi à la racine.
// base './' + HashRouter => fonctionne aussi sous un sous-chemin (projet Pages).
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: { chunkSizeWarningLimit: 900 },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
})
