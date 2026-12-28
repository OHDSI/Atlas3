import type { Concept, ComparisonResultItem } from '@/models/concept-set.types'

/**
 * Identity of a source code. Codes that come from the site's
 * SOURCE_TO_CONCEPT_MAP all carry concept id 0, so they are told apart by
 * vocabulary and code instead.
 */
export function sourceCodeKey(c: Concept): string {
  return c.conceptId > 0 ? String(c.conceptId) : `0|${c.vocabularyId}|${c.conceptCode}`
}

/**
 * Diff two concept lists into the shared ComparisonResultItem shape
 * (left-only / right-only / both), matching rows by `keyOf` (concept id by
 * default). Used for the client-side Compare modes (expression concepts and
 * source codes); the included-concepts mode is diffed server-side by the
 * WebAPI compare endpoint.
 */
export function diffConceptLists(
  list1: Concept[],
  list2: Concept[],
  keyOf: (c: Concept) => string = c => String(c.conceptId)
): ComparisonResultItem[] {
  const m1 = new Map(list1.map(c => [keyOf(c), c]))
  const m2 = new Map(list2.map(c => [keyOf(c), c]))
  const keys = new Set<string>([...m1.keys(), ...m2.keys()])

  const rows: ComparisonResultItem[] = []
  for (const key of keys) {
    const a = m1.get(key)
    const b = m2.get(key)
    const src = (a ?? b) as Concept
    rows.push({
      conceptId: src.conceptId,
      conceptIn1Only: a && !b ? 1 : 0,
      conceptIn2Only: b && !a ? 1 : 0,
      conceptIn1And2: a && b ? 1 : 0,
      conceptName: src.conceptName,
      conceptCode: src.conceptCode,
      conceptClassId: src.conceptClassId,
      domainId: src.domainId,
      vocabularyId: src.vocabularyId,
      standardConcept: src.standardConcept ?? null,
      invalidReason: src.invalidReason ?? null,
      validStartDate: null,
      validEndDate: null,
      nameMismatch: !!(a && b && a.conceptName !== b.conceptName),
    })
  }
  return rows
}
