/**
 * WebAPI Store
 * Manages CDM sources and generation jobs
 */
import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useCohortStore } from '@/stores/cohort'
import { useNotifications } from '@/stores/notifications'
import { useSourceAccessFor } from '@/composables/useEntityAccess'
import type { CDMSource, GenerationJob, CohortGenerationInfoList } from '@/models/webapi.types'
import { isGenerationActive } from '@/models/webapi.types'
import { fetchCDMSources } from '@/services/source.service'
import {
  cancelCohortGeneration as cancelCohortGenerationRequest,
  generateCohort as generateCohortRequest,
  getCohortGenerationInfo,
} from '@/services/cohort-definition.service'
import { useExecutionPolling } from '@/composables/useExecutionPolling'
import { logger } from '@/utils/logger'
import { useI18n } from '@/composables/useI18n'

const SELECTION_STORAGE_KEYS = ['selectedVocabulary', 'selectedEvidence', 'selectedResults']

export const useWebAPIStore = defineStore('webapi', () => {
  const { tv } = useI18n()
  // State
  const sources = ref<CDMSource[]>([])
  const selectedSource = ref<string | null>(null)
  // The user's Results choice for this session, shared by the Configuration
  // radios and every record-count source picker. Mirrored to localStorage.
  const selectedResultsKey = ref<string | null>(localStorage.getItem('selectedResults'))
  const generationJobs = ref<Map<number, GenerationJob>>(new Map())
  const isLoadingSources = ref(false)
  const sourcesLoaded = ref(false)

  const authStore = useAuthStore()
  const sourceAccess = useSourceAccessFor()
  // admin:source can list sources it cannot query, so selection must only consider readable ones.
  const isReadable = (s: CDMSource) => sourceAccess.canRead(s.sourceId)

  // Getters
  const sourcesList = computed(() => sources.value)

  const currentSource = computed(() => {
    if (!selectedSource.value) return null
    return sources.value.find(s => s.sourceKey === selectedSource.value) ?? null
  })

  const activeJobs = computed(() => {
    return Array.from(generationJobs.value.values()).filter(job => isGenerationActive(job.status))
  })

  function getJobById(id: number): GenerationJob | undefined {
    return generationJobs.value.get(id)
  }

  function getJobsByCohortId(cohortId: number): GenerationJob[] {
    return Array.from(generationJobs.value.values()).filter(
      job => job.cohortDefinitionId === cohortId
    )
  }

  // A CDM daimon implies vocabulary tables (WebAPI falls back to the CDM schema).
  const vocabularySources = computed(() => {
    return sources.value.filter(
      s =>
        isReadable(s) &&
        s.daimons?.some(d => d.daimonType === 'Vocabulary' || d.daimonType === 'CDM')
    )
  })

  /**
   * Sources that can report record and person counts. A vocabulary source
   * knows the concepts; only a source with a Results daimon knows how often
   * they occur in that data.
   */
  const resultsSources = computed(() => {
    return sources.value.filter(
      s => isReadable(s) && s.daimons?.some(d => d.daimonType === 'Results')
    )
  })

  /** Sources an analysis can be generated against: readable, with CDM and Results daimons. */
  const generationSources = computed(() => {
    return sources.value.filter(
      s =>
        isReadable(s) &&
        s.daimons?.some(d => d.daimonType === 'CDM') &&
        s.daimons?.some(d => d.daimonType === 'Results')
    )
  })

  /** Returns validated vocabulary source key, auto-correcting invalid localStorage values */
  function getValidVocabularySource(): string | null {
    const storedVocab = localStorage.getItem('selectedVocabulary')

    if (
      storedVocab &&
      storedVocab.trim() !== '' &&
      storedVocab !== 'null' &&
      storedVocab !== 'undefined'
    ) {
      if (vocabularySources.value.some(s => s.sourceKey === storedVocab)) {
        return storedVocab
      }
      logger.warn('WebAPIStore', 'Stored vocabulary source not found', { stored: storedVocab })
    }

    const firstVocabSource = priorityDefault('Vocabulary') ?? vocabularySources.value[0]
    if (firstVocabSource) {
      localStorage.setItem('selectedVocabulary', firstVocabSource.sourceKey)
      return firstVocabSource.sourceKey
    }

    return null
  }

  /** Results source chosen in Configuration, else the highest-priority readable one. */
  function getValidResultsSource(): string | null {
    const stored = selectedResultsKey.value
    if (stored && resultsSources.value.some(s => s.sourceKey === stored)) {
      return stored
    }
    return priorityDefault('Results')?.sourceKey ?? null
  }

  /**
   * Change the session's Results selection. Used both by the Configuration
   * radios and by the record-count source pickers on concept tables.
   */
  function setResultsSource(sourceKey: string | null): void {
    selectedResultsKey.value = sourceKey || null
    if (sourceKey) localStorage.setItem('selectedResults', sourceKey)
    else localStorage.removeItem('selectedResults')
  }

  /** Highest daimon priority of the given type wins; list order breaks ties. */
  function priorityDefault(daimonType: string): CDMSource | undefined {
    const priorityOf = (s: CDMSource) =>
      Math.max(...s.daimons.filter(d => d.daimonType === daimonType).map(d => d.priority ?? 0))
    return sources.value
      .filter(s => isReadable(s) && s.daimons?.some(d => d.daimonType === daimonType))
      .reduce<CDMSource | undefined>(
        (best, s) => (!best || priorityOf(s) > priorityOf(best) ? s : best),
        undefined
      )
  }

  /** Drops stored selections the current user can no longer see so defaults apply again. */
  function reconcileStoredSelections(): void {
    const stored: Array<[string, string]> = [
      ['selectedVocabulary', 'Vocabulary'],
      ['selectedEvidence', 'CEM'],
      ['selectedResults', 'Results'],
    ]
    for (const [storageKey, daimonType] of stored) {
      const value = localStorage.getItem(storageKey)
      if (!value) continue
      const visible = sources.value.some(
        s =>
          s.sourceKey === value &&
          isReadable(s) &&
          s.daimons?.some(d => d.daimonType === daimonType)
      )
      if (!visible) {
        logger.info('WebAPIStore', 'Stored source no longer available, resetting', {
          storageKey,
          value,
        })
        localStorage.removeItem(storageKey)
        if (storageKey === 'selectedResults') selectedResultsKey.value = null
      }
    }
  }

  // Actions
  function setSources(sourcesList: CDMSource[]) {
    sources.value = sourcesList
    sourcesLoaded.value = true
    // An empty list is usually a failed fetch; keep the user's choices.
    if (sourcesList.length === 0) return
    reconcileStoredSelections()
    const stillVisible = sourcesList.some(s => s.sourceKey === selectedSource.value && isReadable(s))
    if (!stillVisible) {
      selectedSource.value =
        priorityDefault('Results')?.sourceKey ?? sourcesList.find(isReadable)?.sourceKey ?? null
      logger.debug('WebAPIStore', 'Auto-selected default source', {
        selected: selectedSource.value,
        sources: sourcesList.map(s => s.sourceKey),
      })
    }
  }

  function setSelectedSource(sourceKey: string) {
    selectedSource.value = sourceKey
  }

  function setLoadingSources(loading: boolean) {
    isLoadingSources.value = loading
  }

  function addGenerationJob(job: GenerationJob) {
    generationJobs.value.set(job.id, job)
  }

  function updateGenerationJob(id: number, job: GenerationJob) {
    generationJobs.value.set(id, job)
  }

  function removeGenerationJob(id: number) {
    generationJobs.value.delete(id)
  }

  function clearJobs() {
    generationJobs.value.clear()
  }

  // Generation workflow actions

  /**
   * Fetch available CDM data sources.
   *
   * Several components call this from their own `onMounted`, so a single page
   * load can ask for the source list four or five times in the same tick.
   * Concurrent callers share the one in-flight request; once it settles the
   * slot is cleared so a later call still refetches.
   */
  let sourcesRequest: Promise<void> | null = null

  let sourceGeneration = 0

  function fetchSources(): Promise<void> {
    if (sourcesRequest) return sourcesRequest
    const generation = ++sourceGeneration
    sourcesRequest = doFetchSources(generation).finally(() => {
      if (generation === sourceGeneration) sourcesRequest = null
    })
    return sourcesRequest
  }

  async function doFetchSources(generation: number): Promise<void> {
    try {
      setLoadingSources(true)
      const result = await fetchCDMSources()
      if (generation !== sourceGeneration) return
      if (result.success) {
        setSources(result.data)
      } else {
        logger.error('WebAPIStore', 'Failed to fetch CDM sources', result.error)
        setSources([])
      }
    } catch (error) {
      if (generation !== sourceGeneration) return
      logger.error('WebAPIStore', 'Unexpected error fetching CDM sources', error)
      setSources([])
    } finally {
      if (generation === sourceGeneration) setLoadingSources(false)
    }
  }

  /** True when any tracked selection (stored or in-memory) is a known source the user can no longer read. */
  function hasLostSelectedSourceAccess(): boolean {
    const keys = [
      selectedSource.value,
      ...SELECTION_STORAGE_KEYS.map(k => localStorage.getItem(k)),
    ]
    return keys.some(key => {
      const source = key ? sources.value.find(s => s.sourceKey === key) : undefined
      return !!source && !isReadable(source)
    })
  }

  // The user/me poll replaces permissions and entityAccess each cycle, so this runs
  // every refresh but only fetches when a selected source lost read access or the user changed.
  watch(
    [() => authStore.user?.login ?? null, () => authStore.permissions, () => authStore.entityAccess],
    ([login], [previousLogin]) => {
      if (login !== previousLogin || hasLostSelectedSourceAccess()) {
        // Never reuse a request made with the previous permissions.
        sourcesRequest = null
        void fetchSources()
      }
    }
  )

  /**
   * Generate cohort for a specific data source.
   *
   * Jobs are keyed by sourceId so they line up with the /info endpoint, which
   * returns entries keyed by `id.sourceId`. When sources aren't loaded we
   * fall back to an existing job slot or the API-supplied id so polling can
   * still match the entry by `info.id.sourceId === job.id`.
   */
  async function generateCohort(
    cohortId: number,
    sourceKey: string
  ): Promise<GenerationJob | null> {
    const source = sources.value.find(s => s.sourceKey === sourceKey)
    const existingJob = getJobsByCohortId(cohortId).find(j => j.sourceKey === sourceKey)
    const knownKey = source?.sourceId ?? existingJob?.id

    if (knownKey != null) {
      // Optimistically show PENDING while the start request is in flight.
      updateGenerationJob(knownKey, {
        id: knownKey,
        cohortDefinitionId: cohortId,
        sourceKey,
        status: 'PENDING',
        startTime: existingJob?.startTime ?? new Date().toISOString(),
      })
    }

    try {
      const result = await generateCohortRequest(cohortId, sourceKey)

      if (result.success) {
        const job = result.data
        const finalKey = knownKey ?? job.id
        if (knownKey != null && knownKey !== finalKey) {
          removeGenerationJob(knownKey)
        }
        updateGenerationJob(finalKey, {
          ...job,
          id: finalKey,
          cohortDefinitionId: cohortId,
          sourceKey,
        })
        pollGenerationStatus(cohortId)
        return job
      }

      // API call resolved but failed — surface as failure so the UI
      // doesn't sit on PENDING forever.
      if (knownKey != null) {
        updateGenerationJob(knownKey, {
          id: knownKey,
          cohortDefinitionId: cohortId,
          sourceKey,
          status: 'FAILED',
          failMessage: result.error.message,
        })
      }
      logger.error('WebAPIStore', 'Failed to generate cohort', result.error)
      return null
    } catch (error) {
      if (knownKey != null) {
        updateGenerationJob(knownKey, {
          id: knownKey,
          cohortDefinitionId: cohortId,
          sourceKey,
          status: 'FAILED',
          failMessage: error instanceof Error ? error.message : tv('cohortDefinitions.generation.failed'),
        })
      }
      logger.error('WebAPIStore', 'Failed to generate cohort', error)
      return null
    }
  }

  async function cancelCohortGeneration(cohortId: number, sourceKey: string): Promise<void> {
    const result = await cancelCohortGenerationRequest(cohortId, sourceKey)
    if (!result.success) {
      logger.error('WebAPIStore', 'Failed to cancel cohort generation', result.error)
      throw new Error(result.error.message)
    }

    const job = getJobsByCohortId(cohortId).find(candidate => candidate.sourceKey === sourceKey)
    if (job) cancellationRequests.add(job.id)

    // Cancellation is cooperative; wait for /info to confirm isCanceled.
    void pollGenerationStatus(cohortId)
  }

  /**
   * Poll generation status every 2 seconds until complete or failed
   */
  const POLL_INTERVAL_MS = 2000 // 2 seconds
  const POLL_TIMEOUT_MS = 300000 // 5 minutes max
  const pollingStops = new Map<number, () => void>()
  const cancellationRequests = new Set<number>()

  function applyGenerationInfo(
    cohortId: number,
    infoList: CohortGenerationInfoList,
    cohortName: string
  ): void {
    for (const info of infoList) {
      // Jobs are keyed by sourceId (matches /info entries directly).
      const existing = generationJobs.value.get(info.id.sourceId)
      // Only update jobs we actually started for this cohort. /info may
      // return entries we don't have a job for, leave those alone.
      if (!existing || existing.cohortDefinitionId !== cohortId) continue

      const source = sources.value.find(s => s.sourceId === info.id.sourceId)
      const sourceKey = source?.sourceKey ?? existing.sourceKey
      const isCanceled = info.isCanceled && !isGenerationActive(info.status)
      const isProvisionalCancellation =
        cancellationRequests.has(info.id.sourceId) &&
        info.status === 'COMPLETE' &&
        info.isValid === false &&
        !info.isCanceled

      // The legacy endpoint persists this intermediate state before the
      // cancellation finishes. Preserve the active row until confirmation.
      if (isProvisionalCancellation) continue

      updateGenerationJob(info.id.sourceId, {
        id: info.id.sourceId,
        cohortDefinitionId: cohortId,
        sourceKey,
        status: isCanceled ? 'CANCELED' : info.status,
        personCount: info.personCount ?? undefined,
        recordCount: info.recordCount ?? undefined,
        startTime: info.startTime ? new Date(info.startTime).toISOString() : existing.startTime,
        endTime:
          info.status === 'COMPLETE' || info.status === 'FAILED' || isCanceled
            ? info.startTime != null && info.executionDuration != null
              ? new Date(info.startTime + info.executionDuration).toISOString()
              : new Date().toISOString()
            : undefined,
        failMessage: info.failMessage ?? undefined,
      })

      if (!isGenerationActive(isCanceled ? 'CANCELED' : info.status)) {
        cancellationRequests.delete(info.id.sourceId)
      }

      if (isGenerationActive(existing.status) && !isCanceled) {
        const params = { name: cohortName, source: source?.sourceName ?? sourceKey }
        if (info.status === 'COMPLETE') {
          useNotifications().success(tv('cohortDefinitions.generation.completedNotification', params))
        } else if (info.status === 'FAILED') {
          useNotifications().danger(tv('cohortDefinitions.generation.failedNotification', params), {
            message: info.failMessage ?? undefined,
          })
        }
      }
    }
  }

  async function pollGenerationStatus(cohortId: number): Promise<void> {
    stopPolling(cohortId)

    const startTime = Date.now()
    // Captured now: the user may leave the cohort page before the run ends.
    const currentCohort = useCohortStore().currentCohort
    const cohortName =
      currentCohort?.id === cohortId && currentCohort.name ? currentCohort.name : `#${cohortId}`

    const polling = useExecutionPolling<{ done: boolean }>({
      intervalMs: POLL_INTERVAL_MS,
      fetcher: async () => {
        const result = await getCohortGenerationInfo(cohortId)

        // An empty/failed response doesn't mean we're done: a freshly kicked
        // off generation may not be indexed yet. Keep polling and rely on the
        // per-cohort terminal-state check to stop.
        if (result.success) {
          applyGenerationInfo(cohortId, result.data, cohortName)
        }

        const stillActive = getJobsByCohortId(cohortId).some(j => isGenerationActive(j.status))

        if (stillActive && Date.now() - startTime > POLL_TIMEOUT_MS) {
          logger.warn('WebAPIStore', `Generation polling timeout for cohort ${cohortId}`)
          return { done: true }
        }

        return { done: !stillActive }
      },
      isTerminal: item => item.done,
      onUpdate: item => {
        if (item.done) {
          pollingStops.delete(cohortId)
        }
      },
    })

    pollingStops.set(cohortId, polling.stop)

    await polling.start()
  }

  /**
   * Stop polling for a specific cohort
   */
  function stopPolling(cohortId: number): void {
    const stop = pollingStops.get(cohortId)
    if (stop) {
      stop()
      pollingStops.delete(cohortId)
    }
  }

  /**
   * Stop all active polling
   */
  function stopAllPolling(): void {
    pollingStops.forEach(stop => stop())
    pollingStops.clear()
  }

  /**
   * Fetch existing generation info for a cohort and convert to GenerationJob format
   * This loads previously generated cohort data from the backend
   */
  async function fetchCohortGenerationInfo(cohortId: number): Promise<void> {
    try {
      const result = await getCohortGenerationInfo(cohortId)

      if (!result.success || result.data.length === 0) {
        return
      }

      const infoList = result.data

      // Convert each generation info to a GenerationJob
      // We need to map sourceId to sourceKey
      for (const info of infoList) {
        // Find the source that matches this sourceId
        const source = sources.value.find(s => s.sourceId === info.id.sourceId)
        if (!source) {
          logger.warn('WebAPIStore', `Could not find source with ID ${info.id.sourceId}`)
          continue
        }

        // Create a GenerationJob from the info
        const isCanceled = info.isCanceled && !isGenerationActive(info.status)
        const job: GenerationJob = {
          id: info.id.sourceId, // Use sourceId as job ID (since we don't have a separate job ID)
          cohortDefinitionId: info.id.cohortDefinitionId,
          sourceKey: source.sourceKey,
          status: isCanceled ? 'CANCELED' : info.status,
          startTime: info.startTime ? new Date(info.startTime).toISOString() : undefined,
          endTime:
            info.executionDuration && info.startTime
              ? new Date(info.startTime + info.executionDuration).toISOString()
              : undefined,
          personCount: info.personCount ?? undefined,
          recordCount: info.recordCount ?? undefined,
          failMessage: info.failMessage ?? undefined,
        }

        addGenerationJob(job)
      }

      if (getJobsByCohortId(cohortId).some(job => isGenerationActive(job.status))) {
        void pollGenerationStatus(cohortId)
      }
    } catch (error) {
      logger.error('WebAPIStore', 'Failed to fetch cohort generation info', error)
    }
  }

  // Cleanup function
  function dispose() {
    stopAllPolling()
  }

  return {
    // State
    sources,
    selectedSource,
    generationJobs,
    isLoadingSources,
    sourcesLoaded,
    // Getters
    sourcesList,
    resultsSources,
    generationSources,
    currentSource,
    activeJobs,
    vocabularySources,
    getJobById,
    getJobsByCohortId,
    getValidVocabularySource,
    getValidResultsSource,
    selectedResultsKey,
    // Actions
    setResultsSource,
    setSources,
    setSelectedSource,
    setLoadingSources,
    addGenerationJob,
    updateGenerationJob,
    removeGenerationJob,
    clearJobs,
    // Generation workflow
    fetchSources,
    fetchCohortGenerationInfo,
    generateCohort,
    cancelCohortGeneration,
    pollGenerationStatus,
    stopPolling,
    stopAllPolling,
    // Cleanup
    dispose,
    // Constants (for testing)
    POLL_INTERVAL_MS,
    POLL_TIMEOUT_MS,
  }
})
