import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// dist — обычная сборка; offline — один index.html, открывается двойным кликом
export default defineConfig(({ mode }) => {
  const off = mode === 'offline'
  return {
    base: './',
    plugins: off ? [viteSingleFile({ removeViteModuleLoader: true })] : [],
    build: {
      outDir: off ? 'dist-offline' : 'dist',
      chunkSizeWarningLimit: 20000,
      assetsInlineLimit: off ? 1e8 : 4096,
      target: 'es2022',
    },
  }
})
