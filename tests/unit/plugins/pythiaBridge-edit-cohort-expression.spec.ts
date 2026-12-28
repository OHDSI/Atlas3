import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { ref } from 'vue'
import type { CohortExpression } from '@/models/circe-types'

vi.mock('@/router', () => ({
  default: {
    push: vi.fn().mockResolvedValue(undefined),
    currentRoute: { value: { name: 'cohort-new', params: {} } },
  },
}))
vi.mock('@/services/concept-set.service', () => ({ createConceptSet: vi.fn(), getConceptSetById: vi.fn() }))

import { setupPythiaBridge } from '@/plugins/host/pythiaBridge'
import { applyCapability } from '@/plugins/host/capabilities/apply'
import { useCohortStore } from '@/stores/cohort'
import p1263 from './host/capabilities/__fixtures__/phenotype-library/1263.json'

function openCopd() {
  const store = useCohortStore()
  store.createNewCohort()
  const doc = ref<CohortExpression>({} as CohortExpression)
  store.attachExpression(doc)
  // Attaching adopts the new cohort's empty definition; fill it in afterwards,
  // as the editor would when the user loads a cohort.
  for (const key of Object.keys(doc.value)) delete (doc.value as Record<string, unknown>)[key]
  Object.assign(doc.value, structuredClone(p1263))
  return doc
}

describe('edit_cohort_expression through the bridge', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    setupPythiaBridge()
  })

  it('patches the definition open in the editor in place', async () => {
    const doc = openCopd()
    const instance = doc.value
    const rules = (p1263 as any).InclusionRules.length

    const res = await applyCapability('edit_cohort_expression', {
      operations: [
        { op: 'replace', path: '/PrimaryCriteria/CriteriaList/1/DrugExposure/Age', value: { Value: 40, Op: 'gte' } },
        { op: 'remove', path: '/InclusionRules/0' },
      ],
      summary: 'Inhaler route from 40, drop the first rule',
    })

    expect(res).toMatchObject({ applied: true, kind: 'patchCohortExpression' })
    expect(doc.value).toBe(instance)
    expect((doc.value as any).PrimaryCriteria.CriteriaList[1].DrugExposure.Age).toEqual({ Value: 40, Op: 'gte' })
    expect(doc.value.InclusionRules).toHaveLength(rules - 1)
    // Everything the patch did not touch is as it was.
    expect(doc.value.ConceptSets).toEqual((p1263 as any).ConceptSets)
  })

  it('leaves the definition alone and says why when an operation cannot apply', async () => {
    const doc = openCopd()
    const res = await applyCapability('edit_cohort_expression', {
      operations: [
        { op: 'remove', path: '/InclusionRules/0' },
        { op: 'remove', path: '/InclusionRules/99' },
      ],
      summary: 'x',
    })
    expect(res.applied).toBe(false)
    expect(res.error).toMatch(/operation 1 .*out of range/)
    expect(JSON.parse(JSON.stringify(doc.value))).toEqual(p1263)
  })

  it('refuses an edit that leaves an invalid definition', async () => {
    const doc = openCopd()
    const res = await applyCapability('edit_cohort_expression', {
      operations: [{ op: 'replace', path: '/PrimaryCriteria/CriteriaList', value: [] }],
      summary: 'x',
    })
    expect(res).toMatchObject({ applied: false, error: expect.stringMatching(/edited definition is invalid: .*no entry event/) })
    expect(JSON.parse(JSON.stringify(doc.value))).toEqual(p1263)
  })

  it('refuses when no cohort is open', async () => {
    const res = await applyCapability('edit_cohort_expression', {
      operations: [{ op: 'remove', path: '/InclusionRules/0' }],
      summary: 'x',
    })
    expect(res).toMatchObject({ applied: false, error: expect.stringMatching(/no cohort is open/) })
  })

  it('reports malformed operations without reaching the editor', async () => {
    const res = await applyCapability('edit_cohort_expression', { operations: 'nope', summary: 'x' })
    expect(res).toMatchObject({ applied: false, error: expect.stringMatching(/not valid JSON/) })
  })
})
