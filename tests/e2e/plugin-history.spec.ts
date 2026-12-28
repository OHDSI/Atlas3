import { test, expect } from '@playwright/test'
import { setupBasicMocks } from './helpers/api-mocks'
import { waitForPageReady } from './helpers/wait-utils'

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
  await waitForPageReady(page)
  // Hold navigation open to reproduce a slow leave guard without a timing race.
  await page.evaluate(async () => {
    const root = document.querySelector('#app') as HTMLElement & {
      __vue_app__: import('vue').App
    }
    const router = root.__vue_app__.config.globalProperties.$router
    await router.push('/cohorts')
    const remove = router.beforeEach(async () => {
      remove()
      await new Promise<void>(resolve => {
        window.addEventListener('release-guard', () => resolve(), { once: true })
        document.body.dataset.guard = 'pending'
      })
    })
  })
  await expect(page).toHaveURL(/#\/cohorts/)
  await expect(view).toHaveCount(0)
  await waitForPageReady(page)
  await page.goBack()
  await expect(page.locator('body')).toHaveAttribute('data-guard', 'pending')
  await expect(page.locator('article', { hasText: path })).toHaveCount(0)
  await page.evaluate(() => window.dispatchEvent(new Event('release-guard')))
  await expect(view).toHaveText(path)
  await expect(view).toBeVisible()
  await page.goForward()
  await expect(page).toHaveURL(/#\/cohorts/)
  await expect(page.locator('article', { hasText: path })).toHaveCount(0)
})
