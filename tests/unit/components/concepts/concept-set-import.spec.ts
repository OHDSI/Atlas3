/**
 * Tests for the pure import helpers used by the Concept Set Editor:
 * parsePastedIds, parsePastedSourceCodes, and parseConceptSetJson.
 */
import { describe, it, expect } from 'vitest'
import {
  parsePastedIds,
  parsePastedSourceCodes,
  parseConceptSetJson,
  indexStandardConceptsBySource,
  collectStandardConcepts,
  conceptsForImportTarget,
} from '@/components/concepts/concept-set-import'
import type { Concept, StandardConceptMapping } from '@/models/concept-set.types'

describe('parsePastedIds', () => {
  it('splits on spaces, commas, semicolons, tabs, and newlines', () => {
    expect(parsePastedIds('201826 313217,4329847;443238\n123\t456')).toEqual([
      201826, 313217, 4329847, 443238, 123, 456,
    ])
  })

  it('de-duplicates while preserving first-seen order', () => {
    expect(parsePastedIds('1 2 2 1 3')).toEqual([1, 2, 3])
  })

  it('ignores empty tokens, zero, negatives, and non-numeric tokens', () => {
    expect(parsePastedIds('  , ; abc 0 -5 12 \n')).toEqual([12])
  })

  it('returns an empty array for empty input', () => {
    expect(parsePastedIds('')).toEqual([])
    expect(parsePastedIds('   \n , ; ')).toEqual([])
  })
})

describe('parsePastedSourceCodes', () => {
  it('splits on commas, semicolons, tabs, and newlines but not inner spaces', () => {
    expect(parsePastedSourceCodes('E11.9, 250.00;44054006\nABC 123')).toEqual([
      'E11.9',
      '250.00',
      '44054006',
      'ABC 123',
    ])
  })

  it('trims surrounding whitespace and drops empty tokens', () => {
    expect(parsePastedSourceCodes('  E11.9  \n\n  ,  250.00 ')).toEqual(['E11.9', '250.00'])
  })

  it('de-duplicates while preserving first-seen order', () => {
    expect(parsePastedSourceCodes('A\nB\nA\nC')).toEqual(['A', 'B', 'C'])
  })

  it('returns an empty array for empty input', () => {
    expect(parsePastedSourceCodes('')).toEqual([])
    expect(parsePastedSourceCodes('  , ; \n ')).toEqual([])
  })
})

describe('parseConceptSetJson', () => {
  const validItem = (overrides: Record<string, unknown> = {}) => ({
    concept: {
      CONCEPT_ID: 201826,
      CONCEPT_NAME: 'Type 2 diabetes mellitus',
      CONCEPT_CODE: '44054006',
      DOMAIN_ID: 'Condition',
      VOCABULARY_ID: 'SNOMED',
      CONCEPT_CLASS_ID: 'Clinical Finding',
      STANDARD_CONCEPT: 'S',
      INVALID_REASON: null,
    },
    isExcluded: false,
    includeDescendants: true,
    includeMapped: false,
    ...overrides,
  })

  it('parses a raw expression shape and maps items with flags preserved', () => {
    const json = JSON.stringify({ items: [validItem()] })
    const result = parseConceptSetJson(json)

    expect(result.ok).toBe(true)
    expect(result.items).toHaveLength(1)
    expect(result.items[0]).toMatchObject({
      conceptId: 201826,
      conceptName: 'Type 2 diabetes mellitus',
      conceptCode: '44054006',
      isExcluded: false,
      includeDescendants: true,
      includeMapped: false,
    })
  })

  it('accepts an expression nested under an "expression" key', () => {
    const json = JSON.stringify({ expression: { items: [validItem({ isExcluded: true })] } })
    const result = parseConceptSetJson(json)

    expect(result.ok).toBe(true)
    expect(result.items).toHaveLength(1)
    expect(result.items[0]).toMatchObject({ isExcluded: true })
  })

  it('returns an error for empty input', () => {
    const result = parseConceptSetJson('   ')
    expect(result.ok).toBe(false)
    expect(result.items).toEqual([])
    expect(result.error).toMatch(/paste a concept set/i)
  })

  it('returns an error for malformed JSON', () => {
    const result = parseConceptSetJson('{ not valid json')
    expect(result.ok).toBe(false)
    expect(result.error).toMatch(/invalid json/i)
  })

  it('returns an error when there is no items array', () => {
    const result = parseConceptSetJson(JSON.stringify({ foo: 'bar' }))
    expect(result.ok).toBe(false)
    expect(result.error).toMatch(/items.*array/i)
  })

  it('returns an error for a non-object top-level value', () => {
    const result = parseConceptSetJson('[1, 2, 3]')
    // Arrays are objects but have no `items` array -> falls through to items check.
    expect(result.ok).toBe(false)
  })

  it('returns an error when an item is missing a valid concept', () => {
    const json = JSON.stringify({ items: [validItem(), { isExcluded: false }] })
    const result = parseConceptSetJson(json)
    expect(result.ok).toBe(false)
    expect(result.error).toMatch(/item 2/i)
  })

  it('returns an error when CONCEPT_ID is not numeric', () => {
    const bad = validItem()
    ;(bad.concept as Record<string, unknown>).CONCEPT_ID = 'nope'
    const result = parseConceptSetJson(JSON.stringify({ items: [bad] }))
    expect(result.ok).toBe(false)
    expect(result.error).toMatch(/concept_id/i)
  })

  it('handles an empty items array as a valid (empty) import', () => {
    const result = parseConceptSetJson(JSON.stringify({ items: [] }))
    expect(result.ok).toBe(true)
    expect(result.items).toEqual([])
  })
})

describe('source code to standard concept mapping', () => {
  const concept = (conceptId: number, conceptCode: string, vocabularyId: string): Concept => ({
    conceptId,
    conceptName: `Concept ${conceptId}`,
    conceptCode,
    domainId: 'Condition',
    vocabularyId,
    conceptClassId: 'Clinical Finding',
    standardConcept: vocabularyId === 'SNOMED' ? 'S' : null,
    invalidReason: null,
  })

  const e119 = concept(45542738, 'E11.9', 'ICD10CM')
  const icd9 = concept(44824073, '250.00', 'ICD9CM')
  const combo = concept(45566731, 'E11.21', 'ICD10CM')
  const unmapped = concept(45600000, 'Z99.9', 'ICD10CM')
  const t2dm = concept(201826, '44054006', 'SNOMED')
  const nephropathy = concept(443731, '127013003', 'SNOMED')

  const mappings: StandardConceptMapping[] = [
    { concept: t2dm, mappedFromIds: [e119.conceptId, icd9.conceptId, combo.conceptId] },
    { concept: nephropathy, mappedFromIds: [combo.conceptId] },
  ]
  const bySource = indexStandardConceptsBySource(mappings)

  describe('indexStandardConceptsBySource', () => {
    it('lists every standard concept a source concept maps to', () => {
      expect(bySource.get(e119.conceptId)).toEqual([t2dm])
      expect(bySource.get(combo.conceptId)).toEqual([t2dm, nephropathy])
    })

    it('has no entry for a source concept without a mapping', () => {
      expect(bySource.has(unmapped.conceptId)).toBe(false)
    })

    it('ignores repeated mapping rows for the same pair', () => {
      const repeated = indexStandardConceptsBySource([
        { concept: t2dm, mappedFromIds: [e119.conceptId, e119.conceptId] },
        { concept: t2dm, mappedFromIds: [e119.conceptId] },
      ])
      expect(repeated.get(e119.conceptId)).toEqual([t2dm])
    })

    it('returns an empty index for no mappings', () => {
      expect(indexStandardConceptsBySource([]).size).toBe(0)
    })
  })

  describe('collectStandardConcepts', () => {
    it('de-duplicates a standard concept that several codes map to', () => {
      expect(collectStandardConcepts([e119, icd9, combo], bySource)).toEqual([t2dm, nephropathy])
    })

    it('contributes nothing for unmapped source concepts', () => {
      expect(collectStandardConcepts([unmapped], bySource)).toEqual([])
      expect(collectStandardConcepts([unmapped, e119], bySource)).toEqual([t2dm])
    })
  })

  describe('conceptsForImportTarget', () => {
    it('returns only the source concepts for the source target', () => {
      expect(conceptsForImportTarget([e119, unmapped], bySource, 'source')).toEqual([
        e119,
        unmapped,
      ])
    })

    it('returns the distinct mapped standard concepts for the standard target', () => {
      expect(conceptsForImportTarget([e119, icd9, unmapped], bySource, 'standard')).toEqual([t2dm])
    })

    it('returns source concepts followed by their standard concepts for both', () => {
      expect(conceptsForImportTarget([e119, combo, unmapped], bySource, 'both')).toEqual([
        e119,
        combo,
        unmapped,
        t2dm,
        nephropathy,
      ])
    })

    it('adds a pasted standard code once when it maps to itself', () => {
      const selfMapped = indexStandardConceptsBySource([
        { concept: t2dm, mappedFromIds: [t2dm.conceptId] },
      ])
      expect(conceptsForImportTarget([t2dm], selfMapped, 'both')).toEqual([t2dm])
    })
  })
})
