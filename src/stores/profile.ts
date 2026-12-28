/**
 * Profile Store
 * Manages person profile state, route params, filters, and highlights.
 */
import { defineStore } from 'pinia'
import { matchesTerms } from '@/utils/list-filters'
import { ref, computed } from 'vue'
import { logger } from '@/utils/logger'
import {
  type PersonProfile,
  type PersonRecord,
  type HighlightColor,
  type CohortConceptSet,
} from '@/models/profile.types'
import { getPerson, getCohortConceptSets } from '@/services/profile.service'
import type { ApiError } from '@/services/api-error'
import { useI18n } from '@/composables/useI18n'

interface RouteParams {
  sourceKey: string | null
  personId: number | null
  cohortDefinitionId?: number | null
}

export const useProfileStore = defineStore('profile', () => {
  const { tv } = useI18n()
  // route mirror
  const sourceKey = ref<string | null>(null)
  const personId = ref<number | null>(null)
  const cohortDefinitionId = ref<number | null>(null)

  // data
  const person = ref<PersonProfile | null>(null)
  const cohortConceptSets = ref<CohortConceptSet[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  // filters
  const domainFilter = ref<Set<string>>(new Set<string>())
  const textFilter = ref<string>('')
  const dateRange = ref<[number, number] | null>(null)

  // highlights
  const highlights = ref<Map<number, HighlightColor>>(new Map())

  function clearPersonState() {
    person.value = null
    error.value = null
    domainFilter.value = new Set()
    textFilter.value = ''
    dateRange.value = null
    highlights.value = new Map()
  }

  function setRouteParams(p: RouteParams) {
    const sourceChanged = p.sourceKey !== sourceKey.value
    const personChanged = p.personId !== personId.value
    sourceKey.value = p.sourceKey
    personId.value = p.personId
    cohortDefinitionId.value = p.cohortDefinitionId ?? null
    if (sourceChanged || personChanged) {
      clearPersonState()
    }
  }

  function reset() {
    personId.value = null
    cohortDefinitionId.value = null
    cohortConceptSets.value = []
    clearPersonState()
  }

  function setDomainFilter(domain: string, on: boolean) {
    const next = new Set(domainFilter.value)
    if (on) next.add(domain)
    else next.delete(domain)
    domainFilter.value = next
  }
  function setTextFilter(s: string) {
    textFilter.value = s
  }
  function setDateRange(range: [number, number] | null) {
    dateRange.value = range
  }

  function applyHighlight(conceptIds: number[], color: HighlightColor) {
    const next = new Map(highlights.value)
    for (const id of conceptIds) {
      if (color === 'none') next.delete(id)
      else next.set(id, color)
    }
    highlights.value = next
  }
  function clearHighlights() {
    highlights.value = new Map()
  }

  // WebAPI answers an unknown person id with a 500 whose message is
  // "Can't find person <id>", not with a 404.
  function isPersonNotFound(err: ApiError): boolean {
    return err.status === 404 || /can't find person/i.test(`${err.body ?? ''} ${err.message}`)
  }

  async function loadPerson(): Promise<void> {
    if (sourceKey.value === null || personId.value === null) return
    loading.value = true
    error.value = null
    try {
      const result = await getPerson(
        sourceKey.value,
        personId.value,
        cohortDefinitionId.value ?? undefined
      )
      if (result.success) {
        person.value = result.data
        if (cohortDefinitionId.value !== null) {
          const cs = await getCohortConceptSets(cohortDefinitionId.value)
          cohortConceptSets.value = cs.success ? cs.data : []
        } else {
          cohortConceptSets.value = []
        }
      } else {
        person.value = null
        error.value = isPersonNotFound(result.error)
          ? tv('profiles.personNotFound', { personId: personId.value, sourceKey: sourceKey.value })
          : result.error.message
        cohortConceptSets.value = []
      }
    } catch (err) {
      person.value = null
      error.value =
        err instanceof Error ? err.message : tv('profiles.loadFailed')
      logger.error('ProfileStore', 'loadPerson failed', err)
    } finally {
      loading.value = false
    }
  }

  const filteredRecords = computed<PersonRecord[]>(() => {
    const records = person.value?.records ?? []
    const dom = domainFilter.value
    const txt = textFilter.value
    const range = dateRange.value
    return records.filter(r => {
      if (dom.size > 0 && !dom.has(r.domain)) return false
      if (!matchesTerms([r.conceptName], txt)) return false
      if (range) {
        const [from, to] = range
        const end = r.endDay ?? r.startDay
        if (r.startDay > to || end < from) return false
      }
      return true
    })
  })

  const domainCounts = computed<Record<string, number>>(() => {
    const counts: Record<string, number> = {}
    for (const r of person.value?.records ?? []) {
      counts[r.domain] = (counts[r.domain] ?? 0) + 1
    }
    return counts
  })

  const observationBands = computed<Array<{ x1: number; x2: number }>>(() => {
    return (person.value?.observationPeriods ?? [])
      .filter(
        (p): p is typeof p & { x1: number; x2: number } =>
          typeof p.x1 === 'number' && typeof p.x2 === 'number'
      )
      .map(p => ({ x1: p.x1, x2: p.x2 }))
  })

  const indexDate = computed<number | null>(() => {
    const cohort = person.value?.cohorts.find(
      c => c.cohortDefinitionId === cohortDefinitionId.value
    )
    if (cohort?.startDate != null) return cohort.startDate
    // records[].startDate can be null on Eunomia (which uses
    // startDay offsets). Pick the smallest defined startDate, or
    // fall back to null when none are present.
    const dates = (person.value?.records ?? [])
      .map(r => r.startDate)
      .filter((d): d is number => typeof d === 'number')
    if (dates.length === 0) return null
    return Math.min(...dates)
  })

  const hasCohortContext = computed(() => cohortDefinitionId.value !== null)

  return {
    // state
    sourceKey,
    personId,
    cohortDefinitionId,
    person,
    cohortConceptSets,
    loading,
    error,
    domainFilter,
    textFilter,
    dateRange,
    highlights,
    // actions
    setRouteParams,
    reset,
    setDomainFilter,
    setTextFilter,
    setDateRange,
    applyHighlight,
    clearHighlights,
    loadPerson,
    // getters
    filteredRecords,
    domainCounts,
    observationBands,
    indexDate,
    hasCohortContext,
  }
})
