import { ref, computed, watch, unref, toValue, type Ref, type ComputedRef, type MaybeRef, type MaybeRefOrGetter, onUnmounted } from 'vue'
import type { ConceptSetReference } from '@/models/cohort.types'
import type { ValidationWarning, ValidationSeverity } from '@/models/cohort-validation.types'
import { validateCohortDefinition } from '@/services/cohort-definition.service'
import { logger } from '@/utils/logger'
import type { CohortExpression } from '@/models/circe-types'
import { findUsedConceptSetIds } from '@/components/cohort-editor/concept-set-usage'
import { useExitCriteriaValidation } from '@/composables/useExitCriteriaValidation'

export interface CohortValidationOptions {
  /** CohortExpression source; accepts either a ref or a reactive object */
  expression: MaybeRef<CohortExpression>
  /** Bumped when the builder wants validation to refresh for expression-context changes. */
  expressionRevision?: Ref<number>
  cohortName: Ref<string>
  cohortDescription: Ref<string>
  cohortId: ComputedRef<number | null>
  /** Bumped only when concept-set membership or concept-set metadata changes. */
  usedConceptSetsRevision?: Ref<number>
  /** Tags assigned to the cohort, checked against the mandatory tag groups. */
  tags?: MaybeRefOrGetter<readonly { id?: number }[]>
  debounceDelay?: number
}

/**
 * `unvalidated`: no validation attempt has completed yet, so the current
 * warning list (empty on init) says nothing about the cohort's design.
 * `validating`: a request is in flight. `validated`: at least one attempt
 * (success, checkV2 failure, or thrown error) has completed and the warning
 * list reflects its outcome. Callers gating an action on "no CRITICAL
 * findings" must treat `unvalidated` as not-yet-cleared, not as clean.
 */
export type ValidationStatus = 'unvalidated' | 'validating' | 'validated'

export interface CohortValidationReturn {
  validationWarnings: Ref<ValidationWarning[]>
  isValidating: ComputedRef<boolean>
  validationStatus: ComputedRef<ValidationStatus>
  groupedWarningsBySeverity: ComputedRef<Record<ValidationSeverity, ValidationWarning[]>>
  highestSeverity: ComputedRef<ValidationSeverity | null>
  highestSeverityColor: ComputedRef<string>
  usedConceptSets: Ref<ConceptSetReference[]>
  triggerValidation: () => void
  cancelValidation: () => void
  clearWarnings: () => void
  resetValidation: () => void
}

export function useCohortValidation(options: CohortValidationOptions): CohortValidationReturn {
  const { cohortName, debounceDelay = 2000 } = options
  const { validateExpression: validateExitCriteria } = useExitCriteriaValidation()

  const validationWarnings = ref<ValidationWarning[]>([])
  const _isValidatingInternal = ref(false)
  const _hasValidatedOnce = ref(false)
  const usedConceptSets = ref<ConceptSetReference[]>([])
  let _currentRunId = 0
  let validationDebounceTimer: ReturnType<typeof setTimeout> | null = null

  const isValidating = computed(() => _isValidatingInternal.value)

  const validationStatus = computed<ValidationStatus>(() => {
    if (_isValidatingInternal.value) return 'validating'
    return _hasValidatedOnce.value ? 'validated' : 'unvalidated'
  })

  const groupedWarningsBySeverity = computed(() => {
    const grouped: Record<ValidationSeverity, ValidationWarning[]> = {
      CRITICAL: [],
      WARNING: [],
      INFO: [],
    }
    validationWarnings.value.forEach((warning: ValidationWarning) => {
      const severityGroup = grouped[warning.severity]
      if (severityGroup) severityGroup.push(warning)
    })
    return grouped
  })

  const highestSeverity = computed((): ValidationSeverity | null => {
    if (validationWarnings.value.length === 0) return null
    if ((groupedWarningsBySeverity.value.CRITICAL?.length ?? 0) > 0) return 'CRITICAL'
    if ((groupedWarningsBySeverity.value.WARNING?.length ?? 0) > 0) return 'WARNING'
    return 'INFO'
  })

  const highestSeverityColor = computed(() => {
    const severity = highestSeverity.value
    if (severity === 'CRITICAL') return 'error'
    if (severity === 'WARNING') return 'warning'
    return 'info'
  })

  function refreshUsedConceptSets() {
    const expressionValue = unref(options.expression)
    const usedIds = findUsedConceptSetIds(expressionValue)
    usedConceptSets.value = (expressionValue.ConceptSets ?? []).flatMap(cs =>
      typeof cs.id === 'number' && usedIds.has(cs.id) ? [{ id: cs.id, name: cs.name ?? '' }] : []
    )
  }

  if (options.usedConceptSetsRevision) {
    watch([() => unref(options.expression), options.usedConceptSetsRevision], refreshUsedConceptSets, {
      immediate: true,
    })
  } else {
    watch(() => unref(options.expression), refreshUsedConceptSets, {
      deep: true,
      immediate: true,
    })
  }

  // Every run carries a token so a response that a later run has superseded is
  // dropped rather than written. Without it a slow check for the previous
  // definition would land last and mark the current one validated against
  // warnings that were never computed for it.
  async function validateCohort() {
    const runId = ++_currentRunId
    try {
      _isValidatingInternal.value = true
      const nameForValidation = cohortName.value || 'Untitled Cohort'
      // The local rules answer before, and without, the server; checkV2 runs the
      // same circe checks, so its response replaces them rather than adding to
      // them. Concatenating would report one defect twice and double the
      // CRITICAL count the generate gate reads.
      validationWarnings.value = validateExitCriteria(unref(options.expression))
      const result = await validateCohortDefinition(
        nameForValidation,
        unref(options.expression),
        toValue(options.tags) ?? []
      )
      if (runId !== _currentRunId) return
      if (result.success) validationWarnings.value = result.data.warnings ?? []
    } catch (error) {
      logger.error('CohortValidation', 'Failed to validate cohort', error)
      if (runId !== _currentRunId) return
      validationWarnings.value = validateExitCriteria(unref(options.expression))
    } finally {
      if (runId === _currentRunId) {
        _isValidatingInternal.value = false
        _hasValidatedOnce.value = true
      }
    }
  }

  function triggerValidation() {
    if (validationDebounceTimer) clearTimeout(validationDebounceTimer)
    validationDebounceTimer = setTimeout(() => { validateCohort() }, debounceDelay)
  }

  function cancelValidation() {
    if (validationDebounceTimer) {
      clearTimeout(validationDebounceTimer)
      validationDebounceTimer = null
    }
  }

  function clearWarnings() {
    validationWarnings.value = []
  }

  // The composable outlives the definition it validated — the editor stays
  // mounted across a version preview and across a change of :id. Callers
  // installing a whole new definition must drop the previous verdict, or a gate
  // reading `validated` + zero CRITICALs opens on a design nothing has checked.
  function resetValidation() {
    cancelValidation()
    _currentRunId++
    validationWarnings.value = []
    _isValidatingInternal.value = false
    _hasValidatedOnce.value = false
  }

  const stopWatch = options.expressionRevision
    ? watch(
        options.expressionRevision,
        () => {
          triggerValidation()
        },
        { flush: 'sync' }
      )
    : () => {}

  const stopTagsWatch = options.tags !== undefined
    ? watch(
        () => (toValue(options.tags) ?? []).map(tag => tag.id).join(','),
        () => {
          triggerValidation()
        }
      )
    : () => {}

  onUnmounted(() => {
    cancelValidation()
    stopWatch()
    stopTagsWatch()
  })

  return {
    validationWarnings,
    isValidating,
    validationStatus,
    groupedWarningsBySeverity,
    highestSeverity,
    highestSeverityColor,
    usedConceptSets,
    triggerValidation,
    cancelValidation,
    clearWarnings,
    resetValidation,
  }
}
