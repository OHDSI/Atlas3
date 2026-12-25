import { describe, it, expect } from 'vitest'

import {
  cohortLayout,
  minTableWidth,
  showsCohortsAsColumns,
} from '@/utils/characterization-cohort-layout'

describe('cohortLayout', () => {
  it.each([
    [0, 'single'],
    [1, 'single'],
    [2, 'comparison'],
    [3, 'columns'],
    [4, 'columns'],
    [5, 'separate'],
    [12, 'separate'],
  ] as const)('maps %i cohorts to %s', (count, layout) => {
    expect(cohortLayout(count)).toBe(layout)
  })
})

describe('showsCohortsAsColumns', () => {
  it('is true for the layouts that put every cohort in one table', () => {
    expect(showsCohortsAsColumns('comparison')).toBe(true)
    expect(showsCohortsAsColumns('columns')).toBe(true)
  })

  it('is false for the layouts with one table per cohort', () => {
    expect(showsCohortsAsColumns('single')).toBe(false)
    expect(showsCohortsAsColumns('separate')).toBe(false)
  })
})

describe('minTableWidth', () => {
  it('adds room for the covariate name to the sized columns', () => {
    expect(minTableWidth([])).toBe(240)
    expect(minTableWidth([112, 112, 44])).toBe(508)
  })
})
