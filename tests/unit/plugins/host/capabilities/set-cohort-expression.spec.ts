/**
 * set_cohort_expression: the agent hands over a whole Circe definition. It is
 * the only way to express designs the per-part capabilities cannot, such as
 * entry on a diagnosis OR a drug with an age limit on the drug only (COPD,
 * library #1263) or a continuous-drug exit over a set of ingredients
 * (opioids, #1182). Fixtures are OHDSI Phenotype Library v3.37.0 definitions.
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { ref } from 'vue'
import { translateCapability, parseCohortExpressionArg } from '@/plugins/host/capabilities/translate'
import { useCohortStore } from '@/stores/cohort'
import type { AgentProposal } from '@/models/agent.types'
import type { CohortExpression } from '@/models/circe-types'

import p1182 from './__fixtures__/phenotype-library/1182.json'
import p1197 from './__fixtures__/phenotype-library/1197.json'
import p1263 from './__fixtures__/phenotype-library/1263.json'
import p1285 from './__fixtures__/phenotype-library/1285.json'

const FIXTURES: Record<number, unknown> = { 1182: p1182, 1197: p1197, 1263: p1263, 1285: p1285 }
const fixture = (id: number) => structuredClone(FIXTURES[id]) as CohortExpression

describe('translateCapability: set_cohort_expression', () => {
  it.each([1182, 1197, 1263, 1285])('accepts library phenotype #%i unchanged', id => {
    const expression = fixture(id)
    const p = translateCapability('set_cohort_expression', { expression }) as Extract<AgentProposal, { kind: 'setCohortExpression' }>
    expect(p?.kind).toBe('setCohortExpression')
    // Nothing the schema does not model is dropped on the way.
    expect(p.expression).toEqual(expression)
  })

  it('accepts the expression as a JSON string', () => {
    const p = translateCapability('set_cohort_expression', { expression: JSON.stringify(fixture(1263)) })
    expect(p?.kind).toBe('setCohortExpression')
  })

  it('accepts a definition without the display-only concept fields, filling them in', () => {
    // How the agent writes concepts: id, name, domain, vocabulary, standard flag.
    const bare = fixture(1263) as any
    for (const cs of bare.ConceptSets) for (const item of cs.expression.items) {
      const { CONCEPT_ID, CONCEPT_NAME, DOMAIN_ID, VOCABULARY_ID, STANDARD_CONCEPT } = item.concept
      item.concept = { CONCEPT_ID, CONCEPT_NAME, DOMAIN_ID, VOCABULARY_ID, STANDARD_CONCEPT }
    }
    const p = translateCapability('set_cohort_expression', { expression: bare }) as Extract<AgentProposal, { kind: 'setCohortExpression' }>
    expect(p?.kind).toBe('setCohortExpression')
    const concept = (p.expression as any).ConceptSets[0].expression.items[0].concept
    expect(concept).toMatchObject({ CONCEPT_CODE: '', STANDARD_CONCEPT_CAPTION: 'Standard', INVALID_REASON_CAPTION: 'Valid' })
  })

  it('explains what is wrong with a rejected definition', () => {
    const r = parseCohortExpressionArg({ expression: { ConceptSets: [{ id: 0, name: 'x', expression: { items: [{ concept: { CONCEPT_ID: 1 } }] } }], PrimaryCriteria: { CriteriaList: [{}] } } })
    expect('problem' in r && r.problem).toMatch(/ConceptSets\.0\.expression\.items\.0\.concept\.CONCEPT_NAME/)
    expect(parseCohortExpressionArg({ expression: '{oops' })).toEqual({ problem: 'expression is not valid JSON' })
  })

  it.each([
    ['no expression', {}],
    ['unparseable string', { expression: '{not json' }],
    ['no entry event', { expression: { ConceptSets: [], PrimaryCriteria: { CriteriaList: [] } } }],
    ['wrong shape', { expression: { ConceptSets: 'x', PrimaryCriteria: 3 } }],
  ])('rejects %s', (_label, args) => {
    expect(translateCapability('set_cohort_expression', args)).toBeNull()
  })
})

describe('applyProposal: setCohortExpression', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('replaces the whole definition in the attached document', () => {
    const store = useCohortStore()
    store.setCohort({ name: 'Test' })
    const doc = ref<CohortExpression>({
      ConceptSets: [{ id: 9, name: 'old', expression: { items: [] } }],
      PrimaryCriteria: { CriteriaList: [{ ConditionOccurrence: { CodesetId: 9 } }] },
      InclusionRules: [{ name: 'stale rule', expression: { Type: 'ALL', CriteriaList: [] } }],
    } as unknown as CohortExpression)
    const instance = doc.value
    store.attachExpression(doc)
    store.markClean()

    const copd = fixture(1263)
    const result = store.applyProposal({ kind: 'setCohortExpression', expression: copd })

    expect(result.applied).toBe(true)
    // Same object, so the mounted editor sees the change; contents fully replaced.
    expect(doc.value).toBe(instance)
    expect(JSON.parse(JSON.stringify(doc.value))).toEqual(copd)
    expect(doc.value.PrimaryCriteria?.CriteriaList).toHaveLength(3)
    expect(store.isDirty).toBe(true)
  })

  it('refuses a definition without an entry event and leaves the document alone', () => {
    const store = useCohortStore()
    store.setCohort({ name: 'Test' })
    const before = { PrimaryCriteria: { CriteriaList: [{ ConditionOccurrence: { CodesetId: 0 } }] }, ConceptSets: [] }
    const doc = ref(structuredClone(before) as unknown as CohortExpression)
    store.attachExpression(doc)
    const result = store.applyProposal({ kind: 'setCohortExpression', expression: { ConceptSets: [], PrimaryCriteria: { CriteriaList: [] } } as unknown as CohortExpression })
    expect(result).toEqual({ applied: false, reason: 'untranslatable-criteria' })
    expect(JSON.parse(JSON.stringify(doc.value))).toEqual(before)
  })
})
