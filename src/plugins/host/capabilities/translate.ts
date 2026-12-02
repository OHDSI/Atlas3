import type { AgentProposal } from '@/models/agent.types'
import type { ExitStrategy } from '@/models/cohort.types'
import routeManifest from '@/router/routes.manifest.json'
import { criteriaTypeForDomain } from '@/components/circe/criteria/criteria-registry'
import { logger } from '@/utils/logger'
import { checkCohortExpression, parsePatchOperations, type CheckedExpression } from './cohort-expression'

interface ConceptItemArgs {
  conceptId?: number
  conceptName?: string
  includeDescendants?: boolean
  isExcluded?: boolean
}

interface ConceptRefArgs extends ConceptItemArgs {
  domain?: string
  // Several concepts for one criterion, filed as one concept set. Takes the
  // place of conceptId/conceptName.
  concepts?: ConceptItemArgs[]
  conceptSetName?: string
}

// Restrictions on the event itself (circe's criterion attributes), as opposed
// to the cohort-wide demographic rule: "the inhaler at 55 or older" while the
// diagnosis counts at any age.
interface EventAttributeArgs {
  minAge?: number
  maxAge?: number
  sex?: 'male' | 'female'
  firstOccurrence?: boolean
  startDateAfter?: string
  startDateBefore?: string
}

interface CriterionArgs extends ConceptRefArgs, EventAttributeArgs {
  group?: 'inclusion' | 'exclusion'
  operator?: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'between'
  value?: number
  value2?: number
  relatedEvents?: RelatedEventArgs[]
  relatedLogic?: 'ALL' | 'ANY'
}

interface RelatedEventArgs extends CriterionArgs {
  temporalWindow?: AgentTemporalWindow
  occurrence?: { type?: string; count?: number }
}

interface ObservationWindowArgs {
  priorDays?: number
  postDays?: number
}

interface ExitCriterionArgs {
  strategy?: 'end_of_observation' | 'fixed_duration' | 'continuous_drug'
  offset?: number
  dateField?: 'START_DATE' | 'END_DATE'
  persistenceWindow?: number
  surveillanceWindow?: number
  concept?: ConceptRefArgs
  concepts?: ConceptItemArgs[]
  conceptSetName?: string
  daysSupplyOverride?: number
}

interface AgentTemporalWindow {
  startDays?: number | null
  endDays?: number | null
}

interface InclusionRuleArgs {
  name?: string
  description?: string
  logicType?: 'ALL' | 'ANY' | 'AT_LEAST' | 'AT_MOST'
  count?: number
  temporalWindow?: AgentTemporalWindow
  events?: CriterionArgs[]
}

type NavigateView = string

interface NavigateArgs {
  view?: NavigateView
  id?: number
  sourceKey?: string
  conceptId?: number
  personId?: number
  executionId?: number
  cohortId?: number
  reason?: string
}

interface StandaloneConceptSetArgs {
  name?: string
  description?: string
  items?: ConceptRefArgs[]
}

interface CohortRefArgs {
  id?: number
  name?: string
}

interface FeatureAnalysisRefArgs {
  id?: number
  name?: string
}

interface CreateFeatureAnalysisArgs {
  name?: string
  description?: string
  type?: 'PRESET' | 'CRITERIA_SET' | 'CUSTOM_FE'
  domain?: string
  statType?: 'PREVALENCE' | 'DISTRIBUTION'
  design?: unknown
}

interface CreateCharacterizationArgs {
  name?: string
  description?: string
  cohorts?: CohortRefArgs[]
  featureAnalyses?: FeatureAnalysisRefArgs[]
}

interface CreatePathwayArgs {
  name?: string
  description?: string
  targetCohorts?: CohortRefArgs[]
  eventCohorts?: CohortRefArgs[]
  combinationWindow?: number
  minCellCount?: number
  maxDepth?: number
  allowRepeats?: boolean
}

interface CreateIncidenceRateArgs {
  name?: string
  description?: string
  targetIds?: number[]
  outcomeIds?: number[]
  timeAtRisk?: {
    start?: { DateField?: 'StartDate' | 'EndDate'; Offset?: number }
    end?: { DateField?: 'StartDate' | 'EndDate'; Offset?: number }
  }
  studyWindow?: { startDate?: string; endDate?: string }
}

type ProposalArgs = CriterionArgs &
  ObservationWindowArgs &
  ExitCriterionArgs &
  InclusionRuleArgs &
  NavigateArgs &
  StandaloneConceptSetArgs &
  CreateFeatureAnalysisArgs &
  CreateCharacterizationArgs &
  CreatePathwayArgs &
  CreateIncidenceRateArgs &
  Record<string, unknown>

interface RouteManifestEntry {
  name: string
  params: string[]
  agentVisible: boolean
}

const routeByName = new Map(
  (routeManifest as RouteManifestEntry[]).map(r => [r.name, r])
)

export function isAgentVisibleView(name: string): boolean {
  return routeByName.get(name)?.agentVisible === true
}

function getViewParams(name: string): string[] {
  return routeByName.get(name)?.params ?? []
}

function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  return Math.random().toString(36).slice(2, 12)
}

/**
 * Read set_cohort_expression's argument: the Circe expression as an object or
 * a JSON string. Returns it ready to apply, or a short description of what is
 * wrong, which goes back to the agent so it can fix the definition.
 */
export function parseCohortExpressionArg(args: Record<string, unknown>): CheckedExpression {
  let raw = args.expression
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw) } catch { return { problem: 'expression is not valid JSON' } }
  }
  return checkCohortExpression(raw)
}

// CIRCE's canonical encoding for "patient must NOT have X": the criterion's
// occurrence count is EXACTLY 0. Shared by every exclusion path below.
const ZERO_OCCURRENCE_CARDINALITY = { type: 'EXACTLY', count: 0, countingMethod: 'ALL' } as const

/**
 * The criteria type an OMOP domain maps to.
 *
 * The mapping lives in the criteria registry now, alongside the editors and the
 * add-criteria menus, so a new domain is added in one place rather than five.
 *
 * The fallback to ConditionOccurrence is kept, since the agent's tool contract
 * expects a criterion for any domain it names, but it is now a logged guess
 * rather than a silent one: producing a condition criterion for, say, a Note
 * domain builds a cohort that describes something other than what was asked for.
 */
export function domainToCriteriaType(domain: string | undefined): string {
  const mapped = criteriaTypeForDomain(domain)
  if (mapped) return mapped

  logger.warn(
    'translate',
    `No criteria type is mapped to domain "${domain}"; falling back to ConditionOccurrence`
  )
  return 'ConditionOccurrence'
}

// Map the agent's index-relative window {startDays,endDays} to ATLAS's
// {startWindow,endWindow}. Days are relative to the index (cohort entry) start:
// negative = before index, >= 0 = after, null/undefined = open-ended (all time).
// An omitted startDays defaults to all-time-prior; an omitted endDays to the
// index date (0). Passing `{}` therefore yields a wide-open [all-time, index]
// window — callers shouldn't, but it is well-defined.
function toEventWindow(
  w: { startDays?: number | null; endDays?: number | null } | undefined,
): Record<string, unknown> | undefined {
  if (!w) return undefined
  const toWindowBound = (d: number | null | undefined, openEndedAfter: boolean) =>
    d === null || d === undefined
      ? { days: null, beforeAfter: openEndedAfter ? 'AFTER' : 'BEFORE', useIndexEnd: false, useEventEnd: false }
      : { days: Math.abs(d), beforeAfter: d < 0 ? 'BEFORE' : 'AFTER', useIndexEnd: false, useEventEnd: false }
  // startDays: undefined and null both mean all-time-prior. endDays: undefined
  // means the index date (0), but explicit null means all-time-after — so only
  // default *undefined* to 0 (a plain `?? 0` would wrongly collapse null to 0).
  return {
    startWindow: toWindowBound(w.startDays ?? null, false),
    endWindow: toWindowBound(w.endDays === undefined ? 0 : w.endDays, true),
  }
}

function deriveRuleName(items: CriterionArgs[], group?: string, logic?: string): string {
  const names = items
    .map(it => (typeof it.conceptName === 'string' ? it.conceptName : null))
    .filter((n): n is string => !!n)
  const groupLabel = group === 'exclusion' ? 'Exclude' : 'Require'
  const join = logic === 'OR' ? ' or ' : ' and '
  if (names.length === 0) return `${groupLabel} criteria`
  if (names.length === 1) return `${groupLabel}: ${names[0]}`
  if (names.length === 2) return `${groupLabel}: ${names.join(join)}`
  // 3+: keep first two, summarise the rest
  return `${groupLabel}: ${names[0]}${join}${names[1]} (+${names.length - 2} more)`
}

// Every criterion the agent injects references its concepts by CodesetId, so
// the set has to carry the concept itself. Shared by entry/inclusion events and
// by the exit criterion, which used to build a named but empty set.
//
// The id is a placeholder: the host bridge swaps it for a cohort-unique numeric
// one before the proposal reaches the store, because only numeric ids survive
// Atlas conversion as a CodesetId.
//
// Items use the internal ConceptSetItem shape, which is what the cohort builder,
// extractConceptSets and the Atlas converter all read. The metadata the agent
// cannot know is a placeholder; the concept-set editor re-resolves it on load.
function conceptSetItem(c: ConceptItemArgs & { domain?: string }): Record<string, unknown> {
  return {
    conceptId: c.conceptId,
    conceptName: c.conceptName,
    conceptCode: '',
    domainId: c.domain ?? '',
    vocabularyId: '',
    conceptClassId: '',
    standardConcept: 'S',
    standardConceptCaption: 'Standard',
    invalidReason: null,
    invalidReasonCaption: 'Unknown',
    validStartDate: Date.UTC(1970, 0, 1),
    validEndDate: Date.UTC(2090, 0, 1),
    includeDescendants: c.includeDescendants ?? true,
    isExcluded: c.isExcluded ?? false,
    includeMapped: false,
  }
}

/**
 * The concept set a criterion carries inside the cohort: one concept
 * (conceptId/conceptName) or a list (`concepts`). Null when neither is usable,
 * or when any listed concept lacks an id or name: dropping one would quietly
 * narrow the criterion.
 */
function embeddedConceptSet(c: ConceptRefArgs): Record<string, unknown> | null {
  const list = Array.isArray(c.concepts) && c.concepts.length > 0 ? c.concepts : null
  if (list) {
    if (list.some(x => !x || typeof x.conceptId !== 'number' || !x.conceptName)) return null
    const included = list.filter(x => !x.isExcluded).map(x => x.conceptName as string)
    const fallbackName = included.length > 2 ? `${included.slice(0, 2).join(', ')} and ${included.length - 2} more` : included.join(', ')
    return {
      id: uid(),
      name: (typeof c.conceptSetName === 'string' && c.conceptSetName.trim()) || fallbackName || 'Concept set',
      conceptCount: list.length,
      items: list.map(x => conceptSetItem({ ...x, domain: c.domain })),
    }
  }
  if (typeof c.conceptId !== 'number' || !c.conceptName) return null
  return {
    id: uid(),
    name: c.conceptName,
    conceptCount: 1,
    items: [conceptSetItem(c)],
  }
}

const genderConcept = (id: number, name: string) => ({
  CONCEPT_ID: id,
  CONCEPT_NAME: name,
  STANDARD_CONCEPT: 'S',
  STANDARD_CONCEPT_CAPTION: 'Standard',
  INVALID_REASON: null,
  INVALID_REASON_CAPTION: 'Unknown',
  CONCEPT_CODE: String(id),
  DOMAIN_ID: 'Gender',
  VOCABULARY_ID: 'Gender',
  CONCEPT_CLASS_ID: 'Gender',
  VALID_START_DATE: Date.UTC(1970, 0, 1),
  VALID_END_DATE: Date.UTC(2090, 0, 1),
})

// The OMOP gender concepts are fixed CDM vocabulary, not something the model
// should be recalling or searching for per source.
const GENDER_CONCEPTS = { male: genderConcept(8507, 'MALE'), female: genderConcept(8532, 'FEMALE') } as const

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const ATLAS_OPERATOR: Record<string, string> = { gt: 'gt', gte: 'gte', lt: 'lt', lte: 'lte', eq: 'eq', between: 'bt' }

/**
 * Circe criterion fields for the attributes on one event: age at the event,
 * sex, a start-date range, and a measurement value. Undefined when there are
 * none; null when one is malformed (refused rather than dropped, since a
 * dropped restriction widens the criterion).
 */
function eventCriteriaFields(args: CriterionArgs): Record<string, unknown> | null | undefined {
  const fields: Record<string, unknown> = {}
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
  if (args.minAge !== undefined && !num(args.minAge)) return null
  if (args.maxAge !== undefined && !num(args.maxAge)) return null
  if (num(args.minAge) && num(args.maxAge)) fields.Age = { Op: 'bt', Value: args.minAge, Extent: args.maxAge }
  else if (num(args.minAge)) fields.Age = { Op: 'gte', Value: args.minAge }
  else if (num(args.maxAge)) fields.Age = { Op: 'lte', Value: args.maxAge }
  if (args.sex !== undefined) {
    if (args.sex !== 'male' && args.sex !== 'female') return null
    fields.Gender = [GENDER_CONCEPTS[args.sex]]
  }
  const after = args.startDateAfter, before = args.startDateBefore
  if ((after !== undefined && !(typeof after === 'string' && ISO_DATE.test(after)))
    || (before !== undefined && !(typeof before === 'string' && ISO_DATE.test(before)))) return null
  if (after && before) fields.OccurrenceStartDate = { Op: 'bt', Value: after, Extent: before }
  else if (after) fields.OccurrenceStartDate = { Op: 'gte', Value: after }
  else if (before) fields.OccurrenceStartDate = { Op: 'lte', Value: before }
  // The measurement value was carried as measurementOperator/Value, which the
  // store never wrote into circe, so "HbA1c above 6.5" matched every HbA1c.
  if (args.operator && num(args.value)) {
    const op = ATLAS_OPERATOR[args.operator]
    if (!op) return null
    if (op === 'bt' && !num(args.value2)) return null
    fields.ValueAsNumber = op === 'bt' ? { Op: op, Value: args.value, Extent: args.value2 } : { Op: op, Value: args.value }
  }
  return Object.keys(fields).length > 0 ? fields : undefined
}

const OCCURRENCE_TYPES: Record<string, 'AT_LEAST' | 'AT_MOST' | 'EXACTLY'> = {
  at_least: 'AT_LEAST',
  at_most: 'AT_MOST',
  exactly: 'EXACTLY',
}

function buildEventFromCriterion(args: CriterionArgs): Record<string, unknown> | null {
  const conceptSet = embeddedConceptSet(args)
  if (!conceptSet) return null
  const criteriaFields = eventCriteriaFields(args)
  if (criteriaFields === null) return null
  const event: Record<string, unknown> = {
    id: uid(),
    criteriaType: domainToCriteriaType(args.domain),
    conceptSet,
  }
  if (criteriaFields) event.criteriaFields = criteriaFields
  if (args.firstOccurrence === true) event.firstOccurrence = true
  if (args.operator && typeof args.value === 'number') {
    event.measurementOperator = args.operator
    event.measurementValue = args.value
    if (typeof args.value2 === 'number') event.measurementValue2 = args.value2
  }
  const related = Array.isArray(args.relatedEvents) ? args.relatedEvents : []
  if (related.length > 0) {
    const events = related.map(buildRelatedEvent)
    // A related event dropped here would widen the criterion without telling
    // the user, so one bad entry refuses the whole criterion.
    if (events.some(e => e === null)) return null
    event.nestedCriteria = {
      id: uid(),
      logicType: args.relatedLogic === 'ANY' ? 'ANY' : 'ALL',
      events,
    }
  }
  return event
}

// Windows on a related event are measured from the parent event's start, which
// is how circe evaluates correlated criteria.
function buildRelatedEvent(args: RelatedEventArgs): Record<string, unknown> | null {
  const event = buildEventFromCriterion(args)
  if (!event) return null
  const window = toEventWindow(args.temporalWindow)
  if (window) event.temporalWindow = window
  if (args.occurrence) {
    const type = OCCURRENCE_TYPES[String(args.occurrence.type ?? '').toLowerCase()]
    const count = args.occurrence.count
    if (!type || typeof count !== 'number' || count < 0) return null
    event.cardinality = { type, count, countingMethod: 'ALL' }
  }
  return event
}

function buildNavigateProposal(args: NavigateArgs): AgentProposal | null {
  const view = args.view
  if (!view || !isAgentVisibleView(view)) return null
  const allowedKeys = getViewParams(view)
  const params: Record<string, string | number> = {}
  for (const k of allowedKeys) {
    const v = (args as Record<string, unknown>)[k]
    if (v !== undefined && v !== null) params[k] = v as string | number
  }
  return {
    kind: 'navigate',
    route: { name: view, params },
    reason: typeof args.reason === 'string' ? args.reason : undefined,
  } as unknown as AgentProposal
}

function buildFeatureAnalysisProposal(args: CreateFeatureAnalysisArgs): AgentProposal | null {
  if (!args.name || !args.type) return null
  return {
    kind: 'createFeatureAnalysis',
    payload: {
      name: args.name,
      description: args.description,
      type: args.type,
      domain: args.domain,
      statType: args.statType,
      design: args.design,
    },
  } as unknown as AgentProposal
}

function buildCharacterizationProposal(args: CreateCharacterizationArgs): AgentProposal | null {
  if (!args.name) return null
  const cohorts = (args.cohorts ?? [])
    .filter(c => typeof c.id === 'number' && typeof c.name === 'string')
    .map(c => ({ id: c.id as number, name: c.name as string }))
  const featureAnalyses = (args.featureAnalyses ?? [])
    .filter(fa => typeof fa.id === 'number')
    .map(fa => ({ id: fa.id as number, name: fa.name }))
  if (cohorts.length === 0 || featureAnalyses.length === 0) return null
  return {
    kind: 'createCharacterization',
    payload: {
      name: args.name,
      description: args.description,
      cohorts,
      featureAnalyses,
    },
  } as unknown as AgentProposal
}

function buildPathwayProposal(args: CreatePathwayArgs): AgentProposal | null {
  if (!args.name) return null
  const targets = (args.targetCohorts ?? [])
    .filter(c => typeof c.id === 'number' && typeof c.name === 'string')
    .map(c => ({ id: c.id as number, name: c.name as string }))
  const events = (args.eventCohorts ?? [])
    .filter(c => typeof c.id === 'number' && typeof c.name === 'string')
    .map(c => ({ id: c.id as number, name: c.name as string }))
  return {
    kind: 'createPathway',
    payload: {
      name: args.name,
      description: args.description,
      targetCohorts: targets,
      eventCohorts: events,
      combinationWindow: args.combinationWindow,
      minCellCount: args.minCellCount,
      maxDepth: args.maxDepth,
      allowRepeats: args.allowRepeats,
    },
  } as unknown as AgentProposal
}

function buildIncidenceRateProposal(args: CreateIncidenceRateArgs): AgentProposal | null {
  if (!args.name) return null
  const tar = args.timeAtRisk
    ? {
        start: {
          DateField: (args.timeAtRisk.start?.DateField ?? 'StartDate') as 'StartDate' | 'EndDate',
          Offset: args.timeAtRisk.start?.Offset ?? 0,
        },
        end: {
          DateField: (args.timeAtRisk.end?.DateField ?? 'EndDate') as 'StartDate' | 'EndDate',
          Offset: args.timeAtRisk.end?.Offset ?? 0,
        },
      }
    : undefined
  return {
    kind: 'createIncidenceRate',
    payload: {
      name: args.name,
      description: args.description,
      targetIds: (args.targetIds ?? []).filter((n): n is number => typeof n === 'number'),
      outcomeIds: (args.outcomeIds ?? []).filter((n): n is number => typeof n === 'number'),
      timeAtRisk: tar,
      studyWindow: args.studyWindow,
    },
  } as unknown as AgentProposal
}

// ----- Update-* proposal builders --------------------------------------------
//
// Each `update_*` tool requires `id` plus any subset of fields the LLM wants
// to change. We pass the partial through to the host bridge, which routes
// it into the matching Pinia store's applyProposal action.

function asConceptRefList(items: unknown): ConceptRefArgs[] {
  if (!Array.isArray(items)) return []
  return items.filter((it): it is ConceptRefArgs =>
    typeof (it as ConceptRefArgs)?.conceptId === 'number' &&
    typeof (it as ConceptRefArgs)?.conceptName === 'string'
  )
}

function asCohortRefList(items: unknown): Array<{ id: number; name: string }> {
  if (!Array.isArray(items)) return []
  return (items as Array<{ id?: unknown; name?: unknown }>)
    .filter(c => typeof c.id === 'number' && typeof c.name === 'string')
    .map(c => ({ id: c.id as number, name: c.name as string }))
}

function asNumberList(xs: unknown): number[] {
  if (!Array.isArray(xs)) return []
  return xs.filter((n): n is number => typeof n === 'number')
}

function buildUpdateConceptSetProposal(args: ProposalArgs): AgentProposal | null {
  const id = (args as { id?: unknown }).id
  if (typeof id !== 'number') return null
  const items = asConceptRefList((args as { items?: unknown }).items).map(it => ({
    conceptId: it.conceptId as number,
    conceptName: it.conceptName as string,
    domain: it.domain,
    includeDescendants: it.includeDescendants ?? true,
    isExcluded: it.isExcluded ?? false,
  }))
  const itemsToAdd = asConceptRefList((args as { itemsToAdd?: unknown }).itemsToAdd).map(it => ({
    conceptId: it.conceptId as number,
    conceptName: it.conceptName as string,
    domain: it.domain,
    includeDescendants: it.includeDescendants ?? true,
    isExcluded: it.isExcluded ?? false,
  }))
  return {
    kind: 'updateConceptSet',
    payload: {
      id,
      name: typeof args.name === 'string' ? args.name : undefined,
      description: typeof args.description === 'string' ? args.description : undefined,
      items: items.length > 0 ? items : undefined,
      itemsToAdd: itemsToAdd.length > 0 ? itemsToAdd : undefined,
    },
  } as unknown as AgentProposal
}

function buildUpdateFeatureAnalysisProposal(args: ProposalArgs): AgentProposal | null {
  const id = (args as { id?: unknown }).id
  if (typeof id !== 'number') return null
  return {
    kind: 'updateFeatureAnalysis',
    payload: {
      id,
      name: typeof args.name === 'string' ? args.name : undefined,
      description: typeof args.description === 'string' ? args.description : undefined,
      type: (args as { type?: unknown }).type as 'PRESET' | 'CRITERIA_SET' | 'CUSTOM_FE' | undefined,
      domain: typeof args.domain === 'string' ? (args.domain as string) : undefined,
      statType: (args as { statType?: unknown }).statType as 'PREVALENCE' | 'DISTRIBUTION' | undefined,
      design: (args as { design?: unknown }).design,
    },
  } as unknown as AgentProposal
}

function buildUpdateCharacterizationProposal(args: ProposalArgs): AgentProposal | null {
  const id = (args as { id?: unknown }).id
  if (typeof id !== 'number') return null
  const cohorts = asCohortRefList((args as { cohorts?: unknown }).cohorts)
  const cohortsToAdd = asCohortRefList((args as { cohortsToAdd?: unknown }).cohortsToAdd)
  const fas = asCohortRefList((args as { featureAnalyses?: unknown }).featureAnalyses)
  const fasToAdd = asCohortRefList((args as { featureAnalysesToAdd?: unknown }).featureAnalysesToAdd)
  return {
    kind: 'updateCharacterization',
    payload: {
      id,
      name: typeof args.name === 'string' ? args.name : undefined,
      description: typeof args.description === 'string' ? args.description : undefined,
      cohorts: cohorts.length > 0 ? cohorts : undefined,
      cohortsToAdd: cohortsToAdd.length > 0 ? cohortsToAdd : undefined,
      featureAnalyses: fas.length > 0 ? fas : undefined,
      featureAnalysesToAdd: fasToAdd.length > 0 ? fasToAdd : undefined,
    },
  } as unknown as AgentProposal
}

function buildUpdatePathwayProposal(args: ProposalArgs): AgentProposal | null {
  const id = (args as { id?: unknown }).id
  if (typeof id !== 'number') return null
  const targets = asCohortRefList((args as { targetCohorts?: unknown }).targetCohorts)
  const targetsToAdd = asCohortRefList((args as { targetCohortsToAdd?: unknown }).targetCohortsToAdd)
  const events = asCohortRefList((args as { eventCohorts?: unknown }).eventCohorts)
  const eventsToAdd = asCohortRefList((args as { eventCohortsToAdd?: unknown }).eventCohortsToAdd)
  const a = args as Record<string, unknown>
  return {
    kind: 'updatePathway',
    payload: {
      id,
      name: typeof args.name === 'string' ? args.name : undefined,
      description: typeof args.description === 'string' ? args.description : undefined,
      targetCohorts: targets.length > 0 ? targets : undefined,
      targetCohortsToAdd: targetsToAdd.length > 0 ? targetsToAdd : undefined,
      eventCohorts: events.length > 0 ? events : undefined,
      eventCohortsToAdd: eventsToAdd.length > 0 ? eventsToAdd : undefined,
      combinationWindow: typeof a.combinationWindow === 'number' ? (a.combinationWindow as number) : undefined,
      minCellCount: typeof a.minCellCount === 'number' ? (a.minCellCount as number) : undefined,
      maxDepth: typeof a.maxDepth === 'number' ? (a.maxDepth as number) : undefined,
      allowRepeats: typeof a.allowRepeats === 'boolean' ? (a.allowRepeats as boolean) : undefined,
    },
  } as unknown as AgentProposal
}

function buildUpdateIncidenceRateProposal(args: ProposalArgs): AgentProposal | null {
  const id = (args as { id?: unknown }).id
  if (typeof id !== 'number') return null
  const a = args as Record<string, unknown>
  const tar = a.timeAtRisk as
    | { start?: { DateField?: string; Offset?: number }; end?: { DateField?: string; Offset?: number } }
    | undefined
  const sw = a.studyWindow as { startDate?: string; endDate?: string } | null | undefined
  const targetIdsToAdd = asCohortRefList(a.targetIdsToAdd).map(t => ({ id: t.id, name: t.name }))
  const outcomeIdsToAdd = asCohortRefList(a.outcomeIdsToAdd).map(o => ({ id: o.id, name: o.name }))
  return {
    kind: 'updateIncidenceRate',
    payload: {
      id,
      name: typeof args.name === 'string' ? args.name : undefined,
      description: typeof args.description === 'string' ? args.description : undefined,
      targetIds: Array.isArray(a.targetIds) ? asNumberList(a.targetIds) : undefined,
      targetIdsToAdd: targetIdsToAdd.length > 0 ? targetIdsToAdd : undefined,
      outcomeIds: Array.isArray(a.outcomeIds) ? asNumberList(a.outcomeIds) : undefined,
      outcomeIdsToAdd: outcomeIdsToAdd.length > 0 ? outcomeIdsToAdd : undefined,
      timeAtRisk: tar
        ? {
            start: {
              DateField: (tar.start?.DateField ?? 'StartDate') as 'StartDate' | 'EndDate',
              Offset: tar.start?.Offset ?? 0,
            },
            end: {
              DateField: (tar.end?.DateField ?? 'EndDate') as 'StartDate' | 'EndDate',
              Offset: tar.end?.Offset ?? 0,
            },
          }
        : undefined,
      studyWindow: sw === null ? null : (sw && sw.startDate && sw.endDate ? { startDate: sw.startDate, endDate: sw.endDate } : undefined),
    },
  } as unknown as AgentProposal
}

function buildStandaloneConceptSetProposal(args: StandaloneConceptSetArgs): AgentProposal | null {
  if (!args.name || !args.items?.length) return null
  return {
    kind: 'createStandaloneConceptSet',
    conceptSet: {
      name: args.name,
      description: args.description,
      items: args.items
        .filter(it => typeof it.conceptId === 'number' && typeof it.conceptName === 'string')
        .map(it => ({
          conceptId: it.conceptId as number,
          conceptName: it.conceptName as string,
          domain: it.domain,
          includeDescendants: it.includeDescendants ?? true,
          isExcluded: it.isExcluded ?? false,
        })),
    },
  } as unknown as AgentProposal
}

export function translateCapability(
  name: string,
  rawArgs: Record<string, unknown>
): AgentProposal | null {
  const args = rawArgs as ProposalArgs
  switch (name) {
    case 'add_criterion': {
      const event = buildEventFromCriterion(args)
      if (!event) return null
      if (args.group === 'inclusion') {
        return {
          kind: 'addInclusionRule',
          rule: {
            id: uid(),
            name: args.conceptName ?? 'Inclusion rule',
            criteriaGroups: [{ id: uid(), logicType: 'ALL', events: [event] }],
          },
        } as unknown as AgentProposal
      }
      if (args.group === 'exclusion') {
        const excEvent = { ...event, cardinality: ZERO_OCCURRENCE_CARDINALITY }
        return {
          kind: 'addInclusionRule',
          rule: {
            id: uid(),
            name: args.conceptName ? `Exclude: ${args.conceptName}` : 'Exclusion',
            criteriaGroups: [{ id: uid(), logicType: 'ALL', events: [excEvent] }],
          },
        } as unknown as AgentProposal
      }
      return { kind: 'addEntryEvent', event } as unknown as AgentProposal
    }

    case 'add_criteria': {
      const items = (args.items as CriterionArgs[] | undefined)
        ?? (args.events as CriterionArgs[] | undefined)
        ?? []
      const isExclusion = args.group === 'exclusion'
      const baseEvents = items
        .map(buildEventFromCriterion)
        .filter(Boolean) as Record<string, unknown>[]
      if (baseEvents.length === 0) return null
      // CIRCE encodes "patient must not have X" as a criterion with
      // cardinality EXACTLY 0. For exclusion groups, force ALL-logic so
      // "0 of A AND 0 of B AND 0 of C" means the patient has none of them.
      // ANY-logic with cardinality 0 would mean "≥1 of these is absent",
      // which is not what an exclusion list means.
      const events = isExclusion
        ? baseEvents.map(e => ({ ...e, cardinality: ZERO_OCCURRENCE_CARDINALITY }))
        : baseEvents
      const logicType = isExclusion
        ? 'ALL'
        : (args.logic === 'OR' ? 'ANY' : 'ALL')
      const ruleName =
        (typeof args.name === 'string' && args.name.trim()) ||
        deriveRuleName(items, typeof args.group === 'string' ? args.group : undefined,
                       typeof args.logic === 'string' ? (args.logic as string) : undefined)
      return {
        kind: 'addInclusionRule',
        rule: {
          id: uid(),
          name: ruleName,
          criteriaGroups: [
            { id: uid(), logicType, events },
          ],
        },
      } as unknown as AgentProposal
    }

    case 'add_qualifying_criterion': {
      const event = buildEventFromCriterion(args as CriterionArgs)
      if (!event) return null
      return { kind: 'addQualifyingCriterion', event } as unknown as AgentProposal
    }

    case 'set_censor_window': {
      const a = args as { startDate?: string; endDate?: string }
      const iso = /^\d{4}-\d{2}-\d{2}$/
      const startDate = typeof a.startDate === 'string' && iso.test(a.startDate) ? a.startDate : undefined
      const endDate = typeof a.endDate === 'string' && iso.test(a.endDate) ? a.endDate : undefined
      if (!startDate && !endDate) return null
      return {
        kind: 'setCensorWindow',
        censorWindow: { startDate: startDate ?? null, endDate: endDate ?? null },
      } as unknown as AgentProposal
    }

    case 'set_era_collapse': {
      const a = args as { gapDays?: number }
      if (typeof a.gapDays !== 'number' || a.gapDays < 0) return null
      return {
        kind: 'setEraCollapse',
        collapseSettings: { collapseType: 'ERA', eraPad: a.gapDays },
      } as unknown as AgentProposal
    }

    case 'set_event_limits': {
      const a = args as { entryEvents?: string; qualifyingEvents?: string; inclusionRuleEvents?: string }
      const norm = (v?: string) => {
        const u = String(v ?? '').toUpperCase()
        return u === 'FIRST' || u === 'ALL' || u === 'LAST' ? (u as 'FIRST' | 'ALL' | 'LAST') : undefined
      }
      const primaryCriteriaLimit = norm(a.entryEvents)
      const qualifyingLimit = norm(a.qualifyingEvents)
      const inclusionQualifyingLimit = norm(a.inclusionRuleEvents)
      if (!primaryCriteriaLimit && !qualifyingLimit && !inclusionQualifyingLimit) return null
      return {
        kind: 'setEventLimits',
        limits: { primaryCriteriaLimit, qualifyingLimit, inclusionQualifyingLimit },
      } as unknown as AgentProposal
    }

    case 'add_demographic_criterion': {
      const a = args as { minAge?: number; maxAge?: number; sex?: string; name?: string }
      const hasMin = typeof a.minAge === 'number'
      const hasMax = typeof a.maxAge === 'number'
      const sex = a.sex === 'male' || a.sex === 'female' ? a.sex : undefined
      if (!hasMin && !hasMax && !sex) return null

      const attributes: Record<string, unknown>[] = []
      if (hasMin && hasMax) {
        attributes.push({ type: 'numericRange', attributeKey: 'age', operator: 'BETWEEN', value: a.minAge, extent: a.maxAge })
      } else if (hasMin) {
        attributes.push({ type: 'numericRange', attributeKey: 'age', operator: 'GREATER_THAN_OR_EQUAL', value: a.minAge })
      } else if (hasMax) {
        attributes.push({ type: 'numericRange', attributeKey: 'age', operator: 'LESS_THAN_OR_EQUAL', value: a.maxAge })
      }
      if (sex) {
        // The OMOP gender concepts are fixed CDM vocabulary, not something the
        // model should be recalling or searching for per source.
        const concept = GENDER_CONCEPTS[sex]
        attributes.push({ type: 'concept', attributeKey: 'gender', concepts: [concept] })
      }

      const label = [
        hasMin && hasMax ? `Age ${a.minAge}-${a.maxAge}` : hasMin ? `Age ${a.minAge}+` : hasMax ? `Age up to ${a.maxAge}` : null,
        sex === 'male' ? 'Male' : sex === 'female' ? 'Female' : null,
      ].filter(Boolean).join(', ')

      // CIRCE keeps demographics out of PrimaryCriteria: they belong to a
      // group's DemographicCriteriaList, so this is always an inclusion rule.
      // (convertInternalToAtlas asserts this — a Demographic event routed to the
      // entry-event list throws rather than silently producing a criterion CIRCE
      // cannot read.)
      const event = { id: uid(), criteriaType: 'Demographic', attributes }
      return {
        kind: 'addInclusionRule',
        rule: {
          id: uid(),
          name: (typeof a.name === 'string' && a.name.trim()) || label,
          criteriaGroups: [{ id: uid(), logicType: 'ALL', events: [event] }],
        },
      } as unknown as AgentProposal
    }

    case 'use_concept_set': {
      const a = args as { conceptSetId?: number; group?: string; name?: string }
      if (a.conceptSetId === undefined) return null
      const group = a.group === 'entry' || a.group === 'exclusion' ? a.group : 'inclusion'
      return {
        kind: 'useConceptSet',
        payload: { conceptSetId: Number(a.conceptSetId), group, name: a.name },
      } as unknown as AgentProposal
    }

    case 'remove_inclusion_rule': {
      const a = args as { name?: string; id?: string | number }
      if (!a.name && a.id === undefined) return null
      return { kind: 'removeInclusionRule', match: { name: a.name, id: a.id } } as unknown as AgentProposal
    }

    case 'remove_entry_event': {
      const a = args as { conceptId?: number; conceptName?: string }
      if (!a.conceptName && a.conceptId === undefined) return null
      return {
        kind: 'removeEntryEvent',
        match: { conceptId: a.conceptId, conceptName: a.conceptName },
      } as unknown as AgentProposal
    }

    case 'set_cohort_expression': {
      const parsed = parseCohortExpressionArg(args)
      if ('problem' in parsed) {
        logger.warn('translate', `set_cohort_expression: ${parsed.problem}`)
        return null
      }
      return { kind: 'setCohortExpression', expression: parsed.expression } as unknown as AgentProposal
    }

    case 'edit_cohort_expression': {
      // The operations apply to whatever the editor holds when the user
      // accepts, so they are checked here for shape only; the bridge applies
      // them and checks the result.
      const parsed = parsePatchOperations(args.operations)
      if ('problem' in parsed) {
        logger.warn('translate', `edit_cohort_expression: ${parsed.problem}`)
        return null
      }
      return { kind: 'patchCohortExpression', operations: parsed.operations } as unknown as AgentProposal
    }

    case 'set_entry_event': {
      const event = buildEventFromCriterion(args as CriterionArgs)
      if (!event) return null
      // Replacing is the default contract. Without it the store appended, so
      // changing the entry event left the cohort qualifying on either one —
      // twice the population, no error anywhere. mode 'add' is the explicit
      // way to qualify on any of several events.
      const replace = (args as { mode?: unknown }).mode !== 'add'
      return { kind: 'addEntryEvent', event, replace } as unknown as AgentProposal
    }

    case 'generate_analysis': {
      const a = args as { analysisType?: string; analysisId?: number; sourceKey?: string }
      const kinds = ['cohort', 'pathway', 'characterization', 'incidenceRate']
      if (!a.analysisType || !kinds.includes(a.analysisType)) return null
      if (typeof a.analysisId !== 'number') return null
      return {
        kind: 'generateAnalysis',
        payload: {
          analysisType: a.analysisType,
          analysisId: a.analysisId,
          ...(a.sourceKey ? { sourceKey: a.sourceKey } : {}),
        },
      } as unknown as AgentProposal
    }

    case 'set_observation_window': {
      const w = args as ObservationWindowArgs
      if (typeof w.priorDays !== 'number' || typeof w.postDays !== 'number') return null
      return {
        kind: 'setObservationPeriod',
        observationPeriod: { priorDays: w.priorDays, postDays: w.postDays },
      }
    }

    case 'add_exit_criterion': {
      const e = args as ExitCriterionArgs
      // CIRCE's EndStrategy is polymorphic over DateOffset | CustomEra only, so
      // there is nothing to map an event-driven exit onto. Anything outside this
      // map is rejected rather than silently degraded to end-of-observation.
      const strategyMap: Record<NonNullable<ExitCriterionArgs['strategy']>, ExitStrategy> = {
        end_of_observation: 'CONTINUOUS_OBSERVATION',
        fixed_duration: 'FIXED_DURATION',
        continuous_drug: 'CONTINUOUS_DRUG',
      }
      const strategy = strategyMap[e.strategy ?? 'end_of_observation']
      if (!strategy) return null
      const exitCriteria: Record<string, unknown> = { strategy }
      if (typeof e.offset === 'number') exitCriteria.offset = e.offset
      if (e.dateField) exitCriteria.dateField = e.dateField
      if (typeof e.persistenceWindow === 'number') exitCriteria.persistenceWindow = e.persistenceWindow
      if (typeof e.surveillanceWindow === 'number') exitCriteria.surveillanceWindow = e.surveillanceWindow
      if (typeof e.daysSupplyOverride === 'number') exitCriteria.daysSupplyOverride = e.daysSupplyOverride
      // The drugs whose continuous exposure defines the exit: a list (every
      // ingredient of the class the cohort entered on) or a single concept.
      const exitConcepts = Array.isArray(e.concepts) && e.concepts.length > 0
        ? { concepts: e.concepts, conceptSetName: e.conceptSetName, domain: 'Drug' }
        : e.concept?.conceptId && e.concept?.conceptName ? e.concept : null
      if (exitConcepts) {
        const set = embeddedConceptSet(exitConcepts)
        if (!set) return null
        exitCriteria.conceptSet = set
      }
      return { kind: 'setCohortExit', exitCriteria } as unknown as AgentProposal
    }

    case 'set_censor_event': {
      const event = buildEventFromCriterion(args as CriterionArgs)
      if (!event) return null
      return { kind: 'addCensoringCriterion', event } as unknown as AgentProposal
    }

    case 'navigate_to':
      return buildNavigateProposal(args as NavigateArgs)

    case 'save_cohort':
      return {
        kind: 'saveCohort',
        name: typeof args.name === 'string' ? args.name : undefined,
        description: typeof args.description === 'string' ? args.description : undefined,
      } as AgentProposal

    case 'create_standalone_concept_set':
      return buildStandaloneConceptSetProposal(args as StandaloneConceptSetArgs)

    case 'create_feature_analysis':
      return buildFeatureAnalysisProposal(args as CreateFeatureAnalysisArgs)

    case 'create_characterization':
      return buildCharacterizationProposal(args as CreateCharacterizationArgs)

    case 'create_pathway':
      return buildPathwayProposal(args as CreatePathwayArgs)

    case 'create_incidence_rate':
      return buildIncidenceRateProposal(args as CreateIncidenceRateArgs)

    case 'update_concept_set':
      return buildUpdateConceptSetProposal(args)

    case 'update_feature_analysis':
      return buildUpdateFeatureAnalysisProposal(args)

    case 'update_characterization':
      return buildUpdateCharacterizationProposal(args)

    case 'update_pathway':
      return buildUpdatePathwayProposal(args)

    case 'update_incidence_rate':
      return buildUpdateIncidenceRateProposal(args)

    case 'add_inclusion_rule': {
      const r = args as InclusionRuleArgs
      const events = (r.events ?? []).map(buildEventFromCriterion)
        .filter(Boolean) as Record<string, unknown>[]
      if (events.length === 0) return null
      const isExcludeGroup = r.logicType === 'AT_MOST' && (r.count ?? 0) === 0
      const finalEvents = isExcludeGroup
        ? events.map(e => ({ ...e, cardinality: ZERO_OCCURRENCE_CARDINALITY }))
        : events
      const tw = toEventWindow(r.temporalWindow)
      const windowedEvents = tw
        ? finalEvents.map(e => ({ ...e, temporalWindow: tw }))
        : finalEvents
      const group: Record<string, unknown> = {
        id: uid(),
        logicType: isExcludeGroup ? 'ALL' : (r.logicType ?? 'ALL'),
        events: windowedEvents,
      }
      if (!isExcludeGroup && r.count !== undefined) group.count = r.count
      const ruleName =
        (typeof r.name === 'string' && r.name.trim()) ||
        deriveRuleName(r.events ?? [], undefined, r.logicType === 'ANY' ? 'OR' : 'AND')
      return {
        kind: 'addInclusionRule',
        rule: {
          id: uid(),
          name: ruleName,
          description: r.description,
          criteriaGroups: [group],
        },
      } as unknown as AgentProposal
    }

    default:
      return null
  }
}
