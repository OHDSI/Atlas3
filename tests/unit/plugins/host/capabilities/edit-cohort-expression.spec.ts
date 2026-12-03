/**
 * edit_cohort_expression: JSON Patch operations on the definition open in the
 * editor, so the agent can change one part of a whole-definition cohort (add a
 * concept, drop a rule, move an age limit) without restating the rest.
 * Fixture: OHDSI Phenotype Library v3.37.0 #1263 (COPD).
 */
import { describe, it, expect } from 'vitest'
import { applyJsonPatch, checkCohortExpression, parsePatchOperations } from '@/plugins/host/capabilities/cohort-expression'
import { translateCapability } from '@/plugins/host/capabilities/translate'
import type { PatchOperation } from '@/models/agent.types'
import p1263 from './__fixtures__/phenotype-library/1263.json'

const copd = () => structuredClone(p1263) as any
const patch = (doc: unknown, ops: unknown[]) => applyJsonPatch(doc, ops as PatchOperation[])

describe('applyJsonPatch', () => {
  it('adds, replaces and removes parts of a library definition', () => {
    const before = copd()
    const r = patch(before, [
      { op: 'add', path: '/ConceptSets/0/expression/items/-', value: { concept: { CONCEPT_ID: 1 }, includeDescendants: true } },
      { op: 'replace', path: '/PrimaryCriteria/CriteriaList/1/DrugExposure/Age', value: { Value: 40, Op: 'gte' } },
      { op: 'remove', path: '/InclusionRules/0' },
    ]) as { doc: any }
    expect(r.doc.ConceptSets[0].expression.items.at(-1).concept.CONCEPT_ID).toBe(1)
    expect(r.doc.PrimaryCriteria.CriteriaList[1].DrugExposure.Age).toEqual({ Value: 40, Op: 'gte' })
    expect(r.doc.InclusionRules).toHaveLength(before.InclusionRules.length - 1)
    // The input is left alone; the patch works on a copy.
    expect(before).toEqual(copd())
  })

  it('moves and copies values', () => {
    const r = patch({ a: [1, 2, 3], b: {} }, [
      { op: 'move', from: '/a/0', path: '/a/-' },
      { op: 'copy', from: '/a', path: '/b/c' },
    ]) as { doc: any }
    expect(r.doc).toEqual({ a: [2, 3, 1], b: { c: [2, 3, 1] } })
  })

  it('decodes ~0 and ~1 in pointers', () => {
    const r = patch({ 'a/b': { '~x': 1 } }, [{ op: 'replace', path: '/a~1b/~0x', value: 2 }]) as { doc: any }
    expect(r.doc).toEqual({ 'a/b': { '~x': 2 } })
  })

  it('passes a test that matches regardless of key order, and stops on one that does not', () => {
    expect(patch({ x: { a: 1, b: 2 } }, [{ op: 'test', path: '/x', value: { b: 2, a: 1 } }])).toEqual({ doc: { x: { a: 1, b: 2 } } })
    const r = patch(copd(), [
      { op: 'test', path: '/InclusionRules/0/name', value: 'some other rule' },
      { op: 'remove', path: '/InclusionRules/0' },
    ])
    expect('problem' in r && r.problem).toMatch(/^operation 0 \(test \/InclusionRules\/0\/name\): test failed: found /)
  })

  it.each([
    [[{ op: 'remove', path: '/InclusionRules/9' }], /operation 0 .*index 9 is out of range \(the array has \d+ items\)/],
    [[{ op: 'replace', path: '/Nope/x', value: 1 }], /nothing at "Nope" under the root \(it is an object with keys /],
    [[{ op: 'replace', path: '/NoSuchKey', value: 1 }], /no "NoSuchKey" to replace .*use add/],
    [[{ op: 'add', path: '/InclusionRules/x', value: 1 }], /"x" is not an array index/],
    [[{ op: 'remove', path: '' }], /use set_cohort_expression/],
    [[{ op: 'move', from: '/ConceptSets', path: '/ConceptSets/0' }], /into itself/],
  ])('names the operation and the reason when one cannot apply: %j', (ops, message) => {
    const r = patch(copd(), ops)
    expect('problem' in r && r.problem).toMatch(message)
  })
})

describe('parsePatchOperations', () => {
  it('accepts operations as an array or a JSON string', () => {
    const ops = [{ op: 'remove', path: '/InclusionRules/0' }]
    expect(parsePatchOperations(ops)).toEqual({ operations: ops })
    expect(parsePatchOperations(JSON.stringify(ops))).toEqual({ operations: ops })
  })

  it.each([
    [undefined, /non-empty array/],
    [[], /non-empty array/],
    ['[oops', /not valid JSON/],
    [[{ op: 'delete', path: '/a' }], /operation 0: op must be one of/],
    [[{ op: 'remove', path: 'InclusionRules/0' }], /JSON Pointer/],
    [[{ op: 'add', path: '/a' }], /add needs value/],
    [[{ op: 'copy', path: '/a' }], /copy needs from/],
  ])('rejects %j', (raw, message) => {
    const r = parsePatchOperations(raw)
    expect('problem' in r && r.problem).toMatch(message)
  })
})

describe('checkCohortExpression', () => {
  it('rejects a criterion that refers to a concept set the definition does not have', () => {
    const doc = copd()
    doc.ConceptSets = doc.ConceptSets.filter((s: any) => s.id !== doc.PrimaryCriteria.CriteriaList[0].ConditionOccurrence.CodesetId)
    const r = checkCohortExpression(doc)
    expect('problem' in r && r.problem).toMatch(/refer to concept set id \d+, which ConceptSets does not define/)
  })
})

describe('translateCapability: edit_cohort_expression', () => {
  it('becomes a patch proposal carrying the operations', () => {
    const operations = [{ op: 'remove', path: '/InclusionRules/0' }]
    expect(translateCapability('edit_cohort_expression', { operations, summary: 'Drop the first rule' }))
      .toEqual({ kind: 'patchCohortExpression', operations })
  })

  it('rejects malformed operations', () => {
    expect(translateCapability('edit_cohort_expression', { operations: [{ op: 'nope', path: '/' }] })).toBeNull()
  })
})
