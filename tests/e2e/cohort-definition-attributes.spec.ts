/**
 * E2E Tests: Cohort Definition Attributes (T046-T047)
 *
 * Tests for no false change detection and round-trip save preservation
 * Phase 4: User Story 2 - Round-Trip Fidelity (P1)
 */

import { test, expect } from '@playwright/test'
import { setupBasicMocks } from './helpers/api-mocks'
import { waitForNetworkIdle } from './helpers/wait-utils'
import * as fs from 'fs'
import * as path from 'path'
import { fileURLToPath } from 'url'

// Load a sample cohort fixture for testing
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const FIXTURES_DIR = path.join(__dirname, '../integration/fixtures/atlas-cohorts')
const sampleCohort = JSON.parse(
  fs.readFileSync(path.join(FIXTURES_DIR, 'cohort-001-simple.json'), 'utf-8')
)

test.describe('Cohort Definition Attributes - False Change Detection', () => {
  test.beforeEach(async ({ page }) => {
    await setupBasicMocks(page)

    // Mock the cohort definition endpoint to return our sample cohort
    await page.route('**/WebAPI/cohortdefinition/1', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 1,
          name: 'Test Cohort',
          description: 'A test cohort for E2E testing',
          // WebAPI serialises `expression` as a JSON string; normalizeRawCohortDefinition
          // JSON.parses it, so the mock has to match the wire shape, not the parsed shape.
          expression: JSON.stringify(sampleCohort),
        }),
      })
    })
  })

  test('T046: opening cohort does not trigger unsaved changes', async ({ page }) => {
    // Navigate to the cohorts list page
    await page.goto('/#/cohorts')
    await waitForNetworkIdle(page)

    // Mock the list of cohorts
    await page.route('**/WebAPI/cohortdefinition', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 1,
            name: 'Test Cohort',
            description: 'A test cohort for E2E testing',
            createdBy: 'test_user',
            createdDate: Date.parse('2024-01-01T00:00:00.000Z'),
            modifiedBy: 'test_user',
            modifiedDate: Date.parse('2024-01-01T00:00:00.000Z'),
          },
        ]),
      })
    })

    // Wait for cohorts list to load
    await page.waitForTimeout(1000)

    // Open an existing cohort by navigating directly
    // (In a real scenario, we'd click on a cohort in the list)
    await page.goto('/#/cohorts/1')
    await waitForNetworkIdle(page)
    await page.waitForTimeout(1000)

    await expect(page.locator('.cohort-builder-view__title-input')).toHaveValue('Test Cohort')
    await expect(page.getByTestId('save-cohort-btn')).toBeDisabled()
    await expect(page.getByTestId('save-cohort-dirty-dot')).toHaveCount(0)

    // Check the browser console for any errors
    const consoleErrors = await page.evaluate(() => {
      return (window as { __testErrors?: Array<{ type: string }> }).__testErrors || []
    })

    // Verify no critical errors in console
    expect(consoleErrors.filter((e: { type: string }) => e.type === 'error')).toHaveLength(0)

    // Take a screenshot for manual verification
    await page.screenshot({
      path: 'tests/e2e/.test-results/cohort-loaded-no-changes.png',
      fullPage: true
    })
  })

  test('T047: round-trip save preserves all attributes', async ({ page }) => {
    const updatedName = 'Renamed Test Cohort'
    await page.route('**/WebAPI/cohortdefinition/1', async route => {
      if (route.request().method() !== 'PUT') return route.fallback()

      const data = route.request().postDataJSON()
      await route.fulfill({ json: { ...data, id: 1 } })
    })

    await page.goto('/#/cohorts/1')
    const nameInput = page.locator('.cohort-builder-view__title-input')
    await expect(nameInput).toHaveValue('Test Cohort')

    // Change only the name so Save is enabled and the expression stays untouched.
    await nameInput.fill(updatedName)
    await expect(page.getByTestId('save-cohort-dirty-dot')).toBeVisible()
    const saveButton = page.getByTestId('save-cohort-btn')
    await expect(saveButton).toBeEnabled()
    const saveResponse = page.waitForResponse(response =>
      response.url().endsWith('/WebAPI/cohortdefinition/1') && response.request().method() === 'PUT'
    )
    await saveButton.click()
    const savedCohortData = (await saveResponse).request().postDataJSON()
    expect(savedCohortData.name).toBe(updatedName)
    const savedExpression = savedCohortData.expression

    // expressionType is a CohortDefinitionDTO field, a sibling of `expression`,
    // not part of the CircE expression itself - assert it at the DTO level.
    expect(savedCohortData.expressionType).toBe(sampleCohort.expressionType)
    expect(savedExpression.cdmVersionRange).toBe(sampleCohort.cdmVersionRange)
    expect(savedExpression.CollapseSettings).toEqual(sampleCohort.CollapseSettings)

    // Verify QualifiedLimit and ExpressionLimit (Phase 2 attributes)
    expect(savedExpression.QualifiedLimit).toEqual(sampleCohort.QualifiedLimit)
    expect(savedExpression.ExpressionLimit).toEqual(sampleCohort.ExpressionLimit)

    // Take a screenshot
    await page.screenshot({
      path: 'tests/e2e/.test-results/cohort-round-trip-save.png',
      fullPage: true
    })
  })
})
