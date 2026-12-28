import { describe, it, expect } from 'vitest'
import { suppressSmallPathways } from '@/utils/pathway-min-cell-count'
import type { PathwayResults } from '@/models/pathway.types'

const results: PathwayResults = {
  pathwayGroups: [
    {
      targetCohortId: 1,
      targetCohortCount: 100,
      totalPathwaysCount: 40,
      pathways: [
        { path: '1', personCount: 20 },
        { path: '1-2', personCount: 10 },
        { path: '2', personCount: 7 },
        { path: '2-1', personCount: 3 },
      ],
    },
    {
      targetCohortId: 2,
      targetCohortCount: 50,
      totalPathwaysCount: 4,
      pathways: [{ path: '1', personCount: 4 }],
    },
  ],
  eventCodes: [
    { code: 1, name: 'A', isCombo: false },
    { code: 2, name: 'B', isCombo: false },
  ],
}

const paths = (r: PathwayResults, groupIndex: number) =>
  r.pathwayGroups[groupIndex]?.pathways.map(p => p.path)

describe('suppressSmallPathways', () => {
  it('hides paths with fewer persons than the minimum cell count', () => {
    const out = suppressSmallPathways(results, 10)
    expect(paths(out, 0)).toEqual(['1', '1-2'])
    expect(paths(out, 1)).toEqual([])
  })

  it('keeps paths whose count equals the minimum cell count', () => {
    expect(paths(suppressSmallPathways(results, 7), 0)).toEqual(['1', '1-2', '2'])
  })

  it('returns the results unchanged when no threshold applies', () => {
    expect(suppressSmallPathways(results, 0)).toBe(results)
    expect(suppressSmallPathways(results, 1)).toBe(results)
    expect(suppressSmallPathways(results, undefined)).toBe(results)
  })

  it('keeps cohort sizes and event codes', () => {
    const out = suppressSmallPathways(results, 10)
    expect(out.pathwayGroups[0]?.targetCohortCount).toBe(100)
    expect(out.pathwayGroups[1]?.targetCohortCount).toBe(50)
    expect(out.eventCodes).toEqual(results.eventCodes)
  })

  it('counts only the shown paths in the pathway total', () => {
    const out = suppressSmallPathways(results, 10)
    expect(out.pathwayGroups[0]?.totalPathwaysCount).toBe(30)
    expect(out.pathwayGroups[1]?.totalPathwaysCount).toBe(0)
  })

  it('does not mutate the input', () => {
    suppressSmallPathways(results, 10)
    expect(results.pathwayGroups[0]?.pathways).toHaveLength(4)
  })
})
