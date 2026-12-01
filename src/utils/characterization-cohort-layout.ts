export type CohortLayout = 'single' | 'comparison' | 'columns' | 'separate'

export const MAX_COHORT_COLUMNS = 4

export function cohortLayout(cohortCount: number): CohortLayout {
  if (cohortCount <= 1) return 'single'
  if (cohortCount === 2) return 'comparison'
  return cohortCount <= MAX_COHORT_COLUMNS ? 'columns' : 'separate'
}

export function showsCohortsAsColumns(layout: CohortLayout): boolean {
  return layout === 'comparison' || layout === 'columns'
}

const COVARIATE_MIN_WIDTH = 240

/**
 * Narrowest a fixed-layout table can get before its only unsized column (the
 * covariate name) collapses, given the widths of the sized columns.
 */
export function minTableWidth(fixedColumnWidths: number[]): number {
  return COVARIATE_MIN_WIDTH + fixedColumnWidths.reduce((sum, width) => sum + width, 0)
}
