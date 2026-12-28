/**
 * The per-part capabilities can build designs that used to need a whole
 * definition: several concepts in one criterion, several OR'd entry events,
 * age or date limits on one event only, and a continuous-drug exit over a set
 * of drugs. Each test runs a capability call through translate and the store,
 * and checks the circe expression that generation would see.
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { ref } from 'vue'
import { translateCapability } from '@/plugins/host/capabilities/translate'
import { useCohortStore } from '@/stores/cohort'
import type { CohortExpression } from '@/models/circe-types'

function editor() {
  const store = useCohortStore()
  store.setCohort({ name: 'Test' })
  const doc = ref<CohortExpression>({ ConceptSets: [], PrimaryCriteria: { CriteriaList: [] } } as unknown as CohortExpression)
  store.attachExpression(doc)
  const apply = (name: string, args: Record<string, unknown>) => {
    const proposal = translateCapability(name, args)
    expect(proposal, `${name} did not translate`).not.toBeNull()
    expect(store.applyProposal(proposal!)).toMatchObject({ applied: true })
  }
  return { doc: doc as unknown as { value: any }, apply }
}

const ids = (set: any) => set.expression.items.map((i: any) => [i.concept.CONCEPT_ID, i.includeDescendants, i.isExcluded])

describe('per-part designs', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('builds one concept set from a concept list, with exclusions', () => {
    const { doc, apply } = editor()
    apply('set_entry_event', {
      domain: 'Condition',
      conceptSetName: 'GI bleeding',
      concepts: [
        { conceptId: 192671, conceptName: 'Gastrointestinal hemorrhage' },
        { conceptId: 4291649, conceptName: 'Bleeding ulcer', includeDescendants: false },
        { conceptId: 74474, conceptName: 'Hemorrhage of rectum and anus', isExcluded: true },
      ],
    })
    const [set] = doc.value.ConceptSets
    expect(set.name).toBe('GI bleeding')
    expect(ids(set)).toEqual([[192671, true, false], [4291649, false, false], [74474, true, true]])
    expect(doc.value.PrimaryCriteria.CriteriaList).toEqual([{ ConditionOccurrence: { CodesetId: set.id } }])
  })

  it('names an unnamed list after its concepts', () => {
    const p = translateCapability('add_criterion', {
      domain: 'Drug', group: 'inclusion',
      concepts: [{ conceptId: 1, conceptName: 'a' }, { conceptId: 2, conceptName: 'b' }, { conceptId: 3, conceptName: 'c' }, { conceptId: 4, conceptName: 'd' }],
    }) as any
    expect(p.rule.criteriaGroups[0].events[0].conceptSet.name).toBe('a, b and 2 more')
  })

  it('refuses a list with an unusable concept rather than dropping it', () => {
    expect(translateCapability('set_entry_event', { domain: 'Drug', concepts: [{ conceptId: 1, conceptName: 'a' }, { conceptName: 'no id' }] })).toBeNull()
    expect(translateCapability('set_entry_event', { domain: 'Drug' })).toBeNull()
  })

  it('adds OR entry events with mode add, each with its own age limit (COPD #1263 shape)', () => {
    const { doc, apply } = editor()
    apply('set_entry_event', { domain: 'Condition', conceptId: 255573, conceptName: 'COPD', firstOccurrence: true })
    apply('set_entry_event', {
      mode: 'add', domain: 'Drug', minAge: 55, firstOccurrence: true,
      concepts: [{ conceptId: 1112921, conceptName: 'ipratropium' }, { conceptId: 1106776, conceptName: 'tiotropium' }],
    })
    const list = doc.value.PrimaryCriteria.CriteriaList
    expect(list).toHaveLength(2)
    expect(list[0].ConditionOccurrence).toMatchObject({ First: true })
    expect(list[0].ConditionOccurrence.Age).toBeUndefined()
    expect(list[1].DrugExposure).toMatchObject({ First: true, Age: { Op: 'gte', Value: 55 } })
    expect(doc.value.ConceptSets).toHaveLength(2)
    // A later replace still replaces.
    apply('set_entry_event', { domain: 'Condition', conceptId: 255573, conceptName: 'COPD' })
    expect(doc.value.PrimaryCriteria.CriteriaList).toHaveLength(1)
  })

  it('writes age range, sex and start-date range on the event itself', () => {
    const { doc, apply } = editor()
    apply('set_entry_event', { domain: 'Condition', conceptId: 1, conceptName: 'x', minAge: 18, maxAge: 64, sex: 'female', startDateAfter: '2015-01-01', startDateBefore: '2019-12-31' })
    const c = doc.value.PrimaryCriteria.CriteriaList[0].ConditionOccurrence
    expect(c.Age).toEqual({ Op: 'bt', Value: 18, Extent: 64 })
    expect(c.Gender).toEqual([expect.objectContaining({ CONCEPT_ID: 8532 })])
    expect(c.OccurrenceStartDate).toEqual({ Op: 'bt', Value: '2015-01-01', Extent: '2019-12-31' })
  })

  it('writes the measurement value it used to drop', () => {
    const { doc, apply } = editor()
    apply('add_criterion', { domain: 'Measurement', group: 'inclusion', conceptId: 3004410, conceptName: 'HbA1c', operator: 'gt', value: 6.5 })
    const m = doc.value.InclusionRules[0].expression.CriteriaList[0].Criteria.Measurement
    expect(m.ValueAsNumber).toEqual({ Op: 'gt', Value: 6.5 })
  })

  it.each([
    [{ minAge: 'old' }],
    [{ sex: 'other' }],
    [{ startDateAfter: '2015/01/01' }],
    [{ operator: 'between', value: 1 }],
  ])('refuses a malformed attribute rather than widening the criterion: %j', extra => {
    expect(translateCapability('add_criterion', { domain: 'Measurement', group: 'inclusion', conceptId: 1, conceptName: 'x', ...extra })).toBeNull()
  })

  it('applies attributes inside inclusion rules too', () => {
    const { doc, apply } = editor()
    apply('add_inclusion_rule', {
      name: 'Inhaler at 40+', logicType: 'ANY',
      events: [{ domain: 'Drug', group: 'inclusion', minAge: 40, concepts: [{ conceptId: 1, conceptName: 'a' }, { conceptId: 2, conceptName: 'b' }] }],
    })
    const d = doc.value.InclusionRules[0].expression.CriteriaList[0].Criteria.DrugExposure
    expect(d.Age).toEqual({ Op: 'gte', Value: 40 })
    expect(ids(doc.value.ConceptSets.find((s: any) => s.id === d.CodesetId))).toEqual([[1, true, false], [2, true, false]])
  })

  it('exits on continuous exposure to a set of drugs, with a days-supply override (opioids #1182 shape)', () => {
    const { doc, apply } = editor()
    apply('set_entry_event', { domain: 'Drug', conceptId: 1, conceptName: 'x' })
    apply('add_exit_criterion', {
      strategy: 'continuous_drug', persistenceWindow: 30, surveillanceWindow: 0, daysSupplyOverride: 7,
      conceptSetName: 'Opioids',
      concepts: [{ conceptId: 1174888, conceptName: 'hydrocodone' }, { conceptId: 1124957, conceptName: 'oxycodone' }],
    })
    const era = doc.value.EndStrategy.CustomEra
    expect(era).toMatchObject({ GapDays: 30, Offset: 0, DaysSupplyOverride: 7 })
    const set = doc.value.ConceptSets.find((s: any) => s.id === era.DrugCodesetId)
    expect(set.name).toBe('Opioids')
    expect(ids(set)).toEqual([[1174888, true, false], [1124957, true, false]])
  })
})
