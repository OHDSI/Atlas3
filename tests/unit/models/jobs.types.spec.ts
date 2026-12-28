import { describe, it, expect } from 'vitest'
import { parseJobType, getJobEntityRoute, JOB_TYPE_LABELS, JOB_TYPE_ICONS, type Job } from '@/models/jobs.types'

describe('parseJobType', () => {
  // The name comes from jobInstance.name, i.e. the Spring Batch job name.
  it('recognises the cacheGeneration executions trexsql writes', () => {
    expect(parseJobType('cacheGeneration')).toBe('cacheGeneration')
  })

  it('gives cacheGeneration a label and an icon', () => {
    expect(JOB_TYPE_LABELS.cacheGeneration).toBeTruthy()
    expect(JOB_TYPE_ICONS.cacheGeneration).toBeTruthy()
  })

  it('does not steal names belonging to other job types', () => {
    expect(parseJobType('generateCohort')).toBe('generateCohort')
    expect(parseJobType('generatePathwayAnalysis')).toBe('generatePathwayAnalysis')
  })

  it('maps the remaining Spring Batch job names the overview shows', () => {
    expect(parseJobType('irAnalysis')).toBe('irAnalysis')
    // Contains "generatecohort", so order decides whether this is right.
    expect(parseJobType('generateCohortCharacterization')).toBe('generateCohortCharacterization')
  })

  it('falls back to UNKNOWN for unrecognised and empty names', () => {
    expect(parseJobType('something else entirely')).toBe('UNKNOWN')
    expect(parseJobType('')).toBe('UNKNOWN')
    expect(parseJobType(null)).toBe('UNKNOWN')
    expect(parseJobType(undefined)).toBe('UNKNOWN')
  })
})

describe('getJobEntityRoute', () => {
  const job = (type: Job['type'], entityId: number | null): Job => ({
    id: 1,
    executionId: 1,
    type,
    name: type,
    status: 'COMPLETED',
    author: 'anonymous',
    startTime: null,
    endTime: null,
    duration: null,
    entityId,
    sourceKey: null,
    exitMessage: null,
  })

  it('links incidence rate jobs to the incidence rate editor', () => {
    expect(getJobEntityRoute(job('irAnalysis', 42))).toBe('/incidence-rates/42')
  })

  it('returns null when the job has no entity', () => {
    expect(getJobEntityRoute(job('irAnalysis', null))).toBeNull()
  })
})
