import { describe, it, expect } from 'vitest'
import { InclusionStatsResultSchema } from '@/models/trexsql.types'

describe('InclusionStatsResultSchema', () => {
  it('parses a well-formed payload', () => {
    const payload = {
      entryEventCount: 15200,
      totalPatientCount: 1178420,
      finalCount: 5180,
      ruleCounts: [
        { ruleIndex: 0, ruleName: 'Adult patients', cumulativeCount: 12341 },
        { ruleIndex: 1, ruleName: 'No prior cancer', cumulativeCount: 8902 },
      ],
      executionTimeMs: 312,
    }
    const result = InclusionStatsResultSchema.safeParse(payload)
    expect(result.success).toBe(true)
  })

  it('rejects payloads missing ruleCounts', () => {
    const payload = {
      entryEventCount: 15200,
      totalPatientCount: 1178420,
      finalCount: 5180,
      executionTimeMs: 312,
    }
    const result = InclusionStatsResultSchema.safeParse(payload)
    expect(result.success).toBe(false)
  })

  it('accepts an empty ruleCounts array (cohort with no inclusion rules)', () => {
    const payload = {
      entryEventCount: 15200,
      totalPatientCount: 1178420,
      finalCount: 15200,
      ruleCounts: [],
      executionTimeMs: 42,
    }
    const result = InclusionStatsResultSchema.safeParse(payload)
    expect(result.success).toBe(true)
  })

  it('keeps the estimate fields of a sampled cache', () => {
    const payload = {
      entryEventCount: 1000,
      totalPatientCount: 20000,
      finalCount: 750,
      ruleCounts: [{
        ruleIndex: 0,
        ruleName: 'A',
        cumulativeCount: 750,
        retainedFraction: 0.75,
        cumulativeCountRange: [650, 850],
        retainedFractionRange: [0.68, 0.81],
      }],
      executionTimeMs: 12,
      approximate: true,
      sampleRate: 0.05,
      entryEventCountRange: [880, 1120],
      finalCountRange: [650, 850],
    }
    const result = InclusionStatsResultSchema.safeParse(payload)
    expect(result.success).toBe(true)
    expect(result.data).toMatchObject({
      approximate: true,
      sampleRate: 0.05,
      entryEventCountRange: [880, 1120],
      finalCountRange: [650, 850],
      ruleCounts: [{ cumulativeCountRange: [650, 850], retainedFraction: 0.75 }],
    })
  })
})
