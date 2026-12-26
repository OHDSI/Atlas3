#!/usr/bin/env node
/**
 * Copies the SystemJS builds of the plugin-runtime dependencies out of
 * node_modules into public/vendor, so the version served to plugins can never
 * drift from package.json.
 */
import { copyFile, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'public', 'vendor')

// Keep the URLs used by pluginRuntime.ts stable across development and production.
const vueSuffix = process.argv.includes('--production') ? '.global.prod.js' : '.global.js'

const ARTIFACTS = [
  {
    from: join(ROOT, 'node_modules', 'single-spa-vue', 'dist', 'system', 'single-spa-vue.js'),
    to: join(OUT, 'single-spa-vue.js'),
  },
  {
    from: join(ROOT, 'node_modules', 'vue', 'dist', `vue${vueSuffix}`),
    to: join(OUT, 'vue.global.js'),
  },
  {
    from: join(ROOT, 'node_modules', 'vue-router', 'dist', `vue-router${vueSuffix}`),
    to: join(OUT, 'vue-router.global.js'),
  },
  {
    from: join(ROOT, 'node_modules', 'systemjs', 'dist', 'system.js'),
    to: join(OUT, 'system.js'),
  },
  {
    from: join(ROOT, 'node_modules', 'systemjs', 'dist', 'extras', 'named-register.js'),
    to: join(OUT, 'named-register.js'),
  },
]

await mkdir(OUT, { recursive: true })

for (const { from, to } of ARTIFACTS) {
  if (!existsSync(from)) {
    console.error(`[build-vendor] missing artifact: ${from}`)
    console.error('[build-vendor] run `npm ci` first, or check the package layout')
    process.exit(1)
  }
  await copyFile(from, to)
  console.log(`[build-vendor] ${to}`)
}
