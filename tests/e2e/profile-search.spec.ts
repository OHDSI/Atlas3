import { test, expect } from '@playwright/test'
import { setupDatasourcesMocks } from './helpers/api-mocks'

/**
 * E2E test for the Profiles search-flow empty state.
 * User picks a data source and types a personId, then submits.
 * Profile demographics should appear with mocked data.
 */
test.describe('Profile search flow', () => {
  test.beforeEach(async ({ page }) => {
    await setupDatasourcesMocks(page)
  })

  test('finds a person from the selected source without a cohort', async ({ page }) => {
    await page.goto('/#/datasources/SYNPUF5K/dashboard')
    const lookup = page.getByRole('link', { name: 'Find a person' })
    await lookup.focus()
    await expect(page.getByRole('tooltip', { name: 'Find a person' })).toBeVisible()
    await lookup.press('Enter')
    await expect(page).toHaveURL(/#\/profiles\/SYNPUF5K$/)

    const personInput = page.locator('[data-test="profile-person-input"] input')
    await expect(personInput).toBeEnabled()
    await personInput.fill('1234')
    // Submit is Enter / blur; there is no separate submit button.
    await personInput.press('Enter')

    await expect(page).toHaveURL(/#\/profiles\/SYNPUF5K\/1234$/)
    await expect(page.locator('[data-test="profile-demographics"]')).toBeVisible()
  })
})
