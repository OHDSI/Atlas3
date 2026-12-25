import { expect, test } from '@playwright/test'
import { setupBasicMocks } from '../helpers/api-mocks'

test('creates a draft by keyboard only after both fields are valid', async ({ page }) => {
  await setupBasicMocks(page)
  await page.goto('/#/concepts')
  await page.getByRole('button', { name: /new concept set/i }).first().click()
  const name = page.getByRole('textbox', { name: /concept set name/i })
  const terms = page.getByRole('textbox', { name: /using search terms/i })
  const create = page.getByTestId('new-concept-set-create')
  await name.fill('   ')
  await name.press('Enter')
  await expect(create).toBeDisabled()
  await name.fill('Keyboard draft')
  await name.press('Tab')
  await expect(terms).toBeFocused()
  await terms.fill('x')
  await terms.press('Enter')
  await expect(page.getByTestId('new-concept-set-error')).toBeVisible()
  await terms.clear()
  await expect(page.getByTestId('new-concept-set-error')).toHaveCount(0)
  await terms.press('Enter')
  await expect(page.locator('.cs-editor__title-input')).toHaveValue('Keyboard draft')
})
