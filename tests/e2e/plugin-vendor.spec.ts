import { readFile } from 'node:fs/promises'
import { test, expect } from '@playwright/test'

test('plugin runtime serves the Vue builds for the current server mode', async ({ request }) => {
  // Playwright uses vite preview for built assets and vite dev otherwise.
  const suffix = process.env.E2E_SERVE_BUILD ? '.global.prod.js' : '.global.js'
  for (const pkg of ['vue', 'vue-router']) {
    const response = await request.get(`/vendor/${pkg}.global.js`)
    expect(response.ok()).toBe(true)
    const expected = await readFile(`node_modules/${pkg}/dist/${pkg}${suffix}`)
    expect((await response.body()).equals(expected), `Expected ${pkg}${suffix}`).toBe(true)
  }
})
