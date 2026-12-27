// Standalone ESM for the headless Pythia agent. No editor or application bootstrap.
import { build } from 'vite'
import { resolve } from 'node:path'
await build({
  configFile: false,
  publicDir: false,
  resolve: { alias: { '@': resolve('src') } },
  build: {
    target: 'es2022',
    outDir: 'dist/cohort-draft',
    lib: {
      entry: resolve('src/plugins/host/capabilities/draft.ts'),
      formats: ['es'],
      fileName: () => 'draft.mjs',
    },
  },
})
