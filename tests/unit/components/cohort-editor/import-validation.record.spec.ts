/**
 * import-validation: unrecognized-field detection inside `z.record` values.
 *
 * CohortExpressionSchema has no record fields today, so the record branch is
 * exercised against a stand-in schema. In Zod 4 the value schema is
 * `valueType` (Zod 3 called it `valueSchema`).
 */
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/composables/useI18n', async () => (await import('../../../helpers/i18n-mock')).mockUseI18n)

vi.mock('@/models/circe-types', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/models/circe-types')>()
  const { z: zod } = await import('zod')
  return {
    ...actual,
    CohortExpressionSchema: zod.object({
      Labels: zod.record(zod.string(), zod.object({ title: zod.string() })).optional(),
    }),
  }
})

import { validateCohortExpression } from '@/components/cohort-editor/import-validation'
import { tr } from '../../../helpers/i18n-mock'

describe('validateCohortExpression with a record field', () => {
  it('reports an unrecognized key inside a record value, with its path and suggestion', () => {
    const result = validateCohortExpression({ Labels: { first: { title: 'a' }, second: { titel: 'b' } } })

    expect(result).toEqual({
      ok: false,
      problems: [
        {
          path: 'Labels.second.titel',
          message: tr('cohortDefinitions.importValidation.unrecognizedField'),
          suggestion: 'title',
        },
      ],
    })
  })

  it('accepts record values that match the value schema', () => {
    const result = validateCohortExpression({ Labels: { first: { title: 'a' } } })

    expect(result).toEqual({ ok: true, expression: { Labels: { first: { title: 'a' } } } })
  })

  it('leaves a non-object record value to the schema check', () => {
    const result = validateCohortExpression({ Labels: ['not', 'a', 'record'] })

    expect(result).toMatchObject({ ok: false, problems: [{ path: 'Labels' }] })
  })
})
