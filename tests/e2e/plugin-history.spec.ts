import { test, expect } from '@playwright/test'
import { setupBasicMocks } from './helpers/api-mocks'

test('Back mounts the plugin inside its page with the original query', async ({ page }) => {
  await setupBasicMocks(page)
  await page.route('**/plugins/hello-world-plugin/index.system.js', route =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `System.register([], function (_export) {
        let view
        return { execute() {
          _export('bootstrap', async () => {})
          _export('mount', async ({ domElement }) => {
            view = document.createElement('article')
            view.textContent = location.hash
            ;(domElement || document.body).appendChild(view)
          })
          _export('unmount', async () => view.remove())
        }}
      })`,
    })
  )

  const path = '#/plugins/hello-world-plugin/list?page=3'
  const view = page.locator('#plugin-hello-world-plugin article')
  await page.goto('/' + path)
  await expect(view).toHaveText(path)
  await page.evaluate(() => { window.location.hash = '#/cohorts' })
  await expect(page).toHaveURL(/#\/cohorts/)
  await expect(view).toHaveCount(0)
  await page.goBack()
  await expect(view).toHaveText(path)
  await expect(view).toBeVisible()
  await page.goForward()
  await expect(page).toHaveURL(/#\/cohorts/)
  await expect(page.locator('article', { hasText: path })).toHaveCount(0)
})
