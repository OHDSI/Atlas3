import { test, expect } from '@playwright/test'
import { setupBasicMocks } from './helpers/api-mocks'

test('a sample opens the full profile in a new tab with cohort context', async ({ page }) => {
  await setupBasicMocks(page)
  const sample = {
    id: 1,
    name: 'Sample A',
    size: 1,
    cohortDefinitionId: 42,
    sourceId: 6,
    elements: [{ personId: '1234', rank: 1, genderConceptId: 8532, age: 52 }],
  }
  await page.route('**/cohortsample/42/SYNPUF1K', route => route.fulfill({
    json: {
      cohortDefinitionId: 42,
      sourceId: 6,
      generationStatus: 'COMPLETE',
      isValid: true,
      samples: [sample],
    },
  }))
  await page.route('**/cohortsample/42/SYNPUF1K/1?fields=elements', route =>
    route.fulfill({ json: sample })
  )

  await page.goto('/#/cohorts/42?report=samples&source=SYNPUF1K')
  await page.getByTestId('cohort-samples-list-row').click()
  await page.locator('[data-test="cohort-sample-profile-link"]').click()
  const fullProfile = page.getByTestId('open-full-profile')
  await expect(fullProfile).toHaveAttribute('href', /#\/profiles\/SYNPUF1K\/1234\/42$/)
  const [tab] = await Promise.all([page.waitForEvent('popup'), fullProfile.click()])
  await expect(tab).toHaveURL(/#\/profiles\/SYNPUF1K\/1234\/42$/)
  await tab.close()
  await expect(page.getByTestId('cohort-report-drawer')).toBeVisible()
})
