import { describe, it, expect } from 'vitest'
import { extractStrategusCohorts, isStrategusSpecification } from '@/utils/strategus-import'

const expression = (conceptSetName: string) => ({
  ConceptSets: [{ id: 0, name: conceptSetName, expression: { items: [] } }],
  PrimaryCriteria: { CriteriaList: [] },
})

const specification = (cohortDefinitions: unknown[], extra: Record<string, unknown> = {}) => ({
  sharedResources: [
    {
      cohortDefinitions,
      attr_class: ['CohortDefinitionSharedResources', 'SharedResources'],
      ...extra,
    },
  ],
  moduleSpecifications: [],
  attr_class: 'AnalysisSpecifications',
})

describe('extractStrategusCohorts', () => {
  it('decodes cohort definitions stored as JSON strings', () => {
    const result = extractStrategusCohorts(
      specification([
        { cohortId: 1, cohortName: 'Celecoxib', cohortDefinition: JSON.stringify(expression('a')) },
        { cohortId: 2, cohortName: 'Diclofenac', cohortDefinition: JSON.stringify(expression('b')) },
      ])
    )

    expect(result.cohorts).toEqual([
      { cohortId: 1, cohortName: 'Celecoxib', expression: expression('a'), problem: null },
      { cohortId: 2, cohortName: 'Diclofenac', expression: expression('b'), problem: null },
    ])
    expect(result.subsetDefinitionCount).toBe(0)
  })

  it('accepts a cohort definition that is already an object', () => {
    const result = extractStrategusCohorts(
      specification([{ cohortId: 3, cohortName: 'GI bleed', cohortDefinition: expression('c') }])
    )

    expect(result.cohorts).toEqual([
      { cohortId: 3, cohortName: 'GI bleed', expression: expression('c'), problem: null },
    ])
  })

  it('finds cohort definitions outside sharedResources', () => {
    const result = extractStrategusCohorts({
      moduleSpecifications: [
        {
          module: 'CustomModule',
          settings: {
            nested: [
              { deeper: { cohortId: '9', name: 'Nested', cohortDefinition: JSON.stringify(expression('n')) } },
            ],
          },
        },
      ],
    })

    expect(result.cohorts).toEqual([
      { cohortId: 9, cohortName: 'Nested', expression: expression('n'), problem: null },
    ])
  })

  it('does not search inside a cohort expression', () => {
    const outer = { ...expression('outer'), cohortDefinition: expression('inner') }
    const result = extractStrategusCohorts(
      specification([{ cohortId: 1, cohortName: 'Outer', cohortDefinition: outer }])
    )

    expect(result.cohorts).toHaveLength(1)
    expect(result.cohorts[0].cohortName).toBe('Outer')
  })

  it('keeps one entry for cohorts repeated with the same id, name and content', () => {
    const entry = { cohortId: 1, cohortName: 'Celecoxib', cohortDefinition: JSON.stringify(expression('a')) }
    const result = extractStrategusCohorts({
      sharedResources: [{ cohortDefinitions: [entry, { ...entry, cohortDefinition: expression('a') }] }],
      moduleSpecifications: [{ settings: { cohortDefinitions: [entry] } }],
    })

    expect(result.cohorts).toHaveLength(1)
  })

  it('keeps cohorts that share a name but differ in id or content', () => {
    const result = extractStrategusCohorts(
      specification([
        { cohortId: 1, cohortName: 'Same', cohortDefinition: expression('a') },
        { cohortId: 2, cohortName: 'Same', cohortDefinition: expression('a') },
        { cohortId: 1, cohortName: 'Same', cohortDefinition: expression('b') },
      ])
    )

    expect(result.cohorts).toHaveLength(3)
  })

  it('counts subset definitions without importing them as cohorts', () => {
    const subsetDef = { name: 'Adults', definitionId: 1, subsetOperators: [] }
    const result = extractStrategusCohorts(
      specification(
        [{ cohortId: 1, cohortName: 'Celecoxib', cohortDefinition: JSON.stringify(expression('a')) }],
        {
          subsetDefs: [JSON.stringify(subsetDef), { ...subsetDef, cohortDefinition: expression('s') }],
          cohortSubsets: [{ cohortId: 1001, subsetId: 1, targetCohortId: 1 }],
        }
      )
    )

    expect(result.cohorts.map((cohort) => cohort.cohortName)).toEqual(['Celecoxib'])
    expect(result.subsetDefinitionCount).toBe(2)
  })

  it('counts subset definitions encoded as one JSON string', () => {
    const result = extractStrategusCohorts(
      specification([], { subsetDefs: JSON.stringify([{ name: 'a' }, { name: 'b' }, { name: 'c' }]) })
    )

    expect(result.cohorts).toEqual([])
    expect(result.subsetDefinitionCount).toBe(3)
  })

  it('flags a cohort definition string that is not valid JSON and keeps the rest', () => {
    const result = extractStrategusCohorts(
      specification([
        { cohortId: 1, cohortName: 'Broken', cohortDefinition: '{ "ConceptSets": [' },
        { cohortId: 2, cohortName: 'Fine', cohortDefinition: JSON.stringify(expression('b')) },
      ])
    )

    expect(result.cohorts).toEqual([
      { cohortId: 1, cohortName: 'Broken', expression: null, problem: 'invalidJson' },
      { cohortId: 2, cohortName: 'Fine', expression: expression('b'), problem: null },
    ])
  })

  it('flags a cohort definition that is not a JSON object', () => {
    const result = extractStrategusCohorts(
      specification([
        { cohortId: 1, cohortName: 'Number', cohortDefinition: '42' },
        { cohortId: 2, cohortName: 'List', cohortDefinition: [expression('a')] },
      ])
    )

    expect(result.cohorts.map((cohort) => cohort.problem)).toEqual(['notAnObject', 'notAnObject'])
  })

  it('leaves the id empty and the name blank when they are missing', () => {
    const result = extractStrategusCohorts(specification([{ cohortDefinition: expression('a') }]))

    expect(result.cohorts).toEqual([
      { cohortId: null, cohortName: '', expression: expression('a'), problem: null },
    ])
  })

  it('returns no cohorts for a specification without cohort definitions', () => {
    expect(extractStrategusCohorts(specification([]))).toEqual({ cohorts: [], subsetDefinitionCount: 0 })
    expect(extractStrategusCohorts({ sharedResources: [{ cohortDefinitions: [{ cohortId: 1, cohortDefinition: null }] }] }).cohorts).toEqual([])
    expect(extractStrategusCohorts(null).cohorts).toEqual([])
    expect(extractStrategusCohorts('text').cohorts).toEqual([])
  })
})

describe('isStrategusSpecification', () => {
  it('recognises the Strategus top-level sections even without cohorts', () => {
    expect(isStrategusSpecification(specification([]))).toBe(true)
    expect(isStrategusSpecification({ moduleSpecifications: [] })).toBe(true)
  })

  it('recognises a document that only embeds cohort definitions', () => {
    expect(
      isStrategusSpecification({ anything: [{ cohortId: 1, cohortDefinition: JSON.stringify(expression('a')) }] })
    ).toBe(true)
  })

  it('does not treat a cohort expression or a non-object as a specification', () => {
    expect(isStrategusSpecification(expression('a'))).toBe(false)
    expect(isStrategusSpecification([specification([])])).toBe(false)
    expect(isStrategusSpecification(null)).toBe(false)
    expect(isStrategusSpecification(42)).toBe(false)
  })
})
