import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  main: {},
  preload: {
    // Een preload in de sandbox moet CommonJS zijn.
    build: { rollupOptions: { output: { format: 'cjs', entryFileNames: '[name].cjs' } } }
  },
  renderer: {
    plugins: [react()],
    // Het startscherm gebruikt het app-icoon uit build/.
    server: { fs: { allow: [import.meta.dirname] } }
  }
})
