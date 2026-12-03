import type { PathwayResults } from '@/models/pathway.types'

export function suppressSmallPathways(
  results: PathwayResults,
  minCellCount: number | null | undefined
): PathwayResults {
  if (!minCellCount || minCellCount <= 1) return results
  return {
    ...results,
    pathwayGroups: results.pathwayGroups.map(group => {
      const pathways = group.pathways.filter(p => p.personCount >= minCellCount)
      return {
        ...group,
        pathways,
        totalPathwaysCount: pathways.reduce((sum, p) => sum + p.personCount, 0),
      }
    }),
  }
}
