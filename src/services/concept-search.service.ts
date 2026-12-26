/**
 * Concept Search Service
 * Business logic for searching and retrieving medical concepts
 */
import {
  ConceptSearchResponseSchema,
  MappedSourceCodeResponseSchema,
  RelatedStandardResponseSchema,
  RecommendedConceptsResponseSchema,
  ComparisonResultSchema,
  type Concept,
  type ComparisonResultItem,
  type ConceptSetExpression,
  type StandardConceptMapping,
} from '@/models/concept-set.types'
import { mapConceptFromAPI, mapComparisonItemFromAPI } from '@/utils/api-mappers'
import { logger } from '@/utils/logger'
import { httpClient, httpPostRead } from '@/services/http-client'
import { unwrap, ApiError, zodIssues, parseOrThrow } from '@/services/api-error'
import { type ApiResult } from '@/types/api'

type ConceptRecordCountResponse = Array<Record<string, number[]>>

export type RecommendedConceptsResult =
  | { available: true; concepts: Concept[] }
  | { available: false; concepts: [] }

// Single implementation for the one endpoint, POST /vocabulary/{sourceKey}/search:
// the ApiResult contract (this used to be the separate searchConceptsResult),
// with the options object — including unused-but-reserved page/pageSize,
// carried over from the original throwing searchConcepts — for callers that
// need a domain filter. Uses httpPostRead: the GET form of this endpoint
// silently returns [] on current WebAPI builds, and POST is a retry-safe read.
export async function searchConcepts(
  sourceKey: string,
  query: string,
  options?: {
    page?: number
    pageSize?: number
    domain?: string | string[]
    lexical?: boolean
    signal?: AbortSignal
  }
): Promise<ApiResult<Concept[]>> {
  return unwrap(async () => {
    if (!query || query.length < 1) {
      return []
    }

    if (!sourceKey || sourceKey.trim() === '' || sourceKey === 'null' || sourceKey === 'undefined') {
      throw new ApiError(
        'Invalid vocabulary source. Please select a valid source in Configuration.',
        0,
        null
      )
    }

    const endpoint = `/vocabulary/${sourceKey}/search`
    const body: Record<string, unknown> = { QUERY: query.trim() }
    const domains = options?.domain
      ? (Array.isArray(options.domain) ? options.domain : [options.domain])
      : []
    if (domains.length > 0) {
      body.DOMAIN_ID = domains
    }
    if (options?.lexical) {
      body.IS_LEXICAL = true
    }
    const data = await httpPostRead<unknown>(endpoint, body, { signal: options?.signal })
    const parsed = parseOrThrow(ConceptSearchResponseSchema, data, 'Invalid concept search response format')

    return parsed.map(mapConceptFromAPI)
  }, 'ConceptSearchService')
}

export async function getConceptById(
  sourceKey: string,
  conceptId: number
): Promise<Concept | null> {
  try {
    const endpoint = `/vocabulary/${sourceKey}/concept/${conceptId}`
    const data = await httpClient<unknown>(endpoint)
    const parsed = ConceptSearchResponseSchema.element.safeParse(data)

    if (!parsed.success) {
      logger.error('ConceptSearch', 'Concept detail validation error', parsed.error)
      throw new ApiError('Invalid concept detail response', 0, zodIssues(parsed.error))
    }

    return mapConceptFromAPI(parsed.data)
  } catch (error) {
    // null strictly means "no such concept" - anything else (transport,
    // validation) propagates so callers don't render a failure as not-found.
    if (error instanceof ApiError && error.status === 404) return null
    logger.error('ConceptSearch', `Failed to fetch concept ${conceptId}`, error)
    throw error
  }
}

/**
 * Resolve a batch of concept IDs to full Concept records in a single request.
 * Uses the WebAPI batch endpoint `POST /vocabulary/{sourceKey}/lookup/identifiers`
 * (the same one `resolveConceptSetExpression` uses for its second hop). This is
 * far cheaper than N individual `getConceptById` GETs when resolving pasted IDs.
 *
 * The endpoint only returns rows for IDs it can resolve, so callers should diff
 * the returned `conceptId`s against the requested list to find unresolved IDs.
 */
export async function getConceptsByIds(
  sourceKey: string,
  conceptIds: number[],
  signal?: AbortSignal,
): Promise<Concept[]> {
  if (!sourceKey || sourceKey.trim() === '' || sourceKey === 'null' || sourceKey === 'undefined') {
    throw new Error('Invalid vocabulary source. Please select a valid source in Configuration.')
  }

  if (conceptIds.length === 0) return []

  const raw = await httpPostRead<unknown>(
    `/vocabulary/${sourceKey}/lookup/identifiers`,
    conceptIds,
    { signal },
  )

  const parsed = ConceptSearchResponseSchema.safeParse(raw)
  if (!parsed.success) {
    logger.error('ConceptSearch', 'lookup/identifiers validation error', parsed.error)
    throw new Error('Invalid concept identifier lookup response format')
  }

  return parsed.data.map(mapConceptFromAPI)
}

/**
 * Resolve a batch of source codes to Concept records in a single request.
 * Uses the WebAPI endpoint `POST /vocabulary/{sourceKey}/lookup/sourcecodes`
 * with a JSON array of source-code strings. Only resolvable codes are returned,
 * so callers should diff the returned `conceptCode`s against the requested list
 * to find unresolved codes.
 */
export async function getConceptsBySourceCodes(
  sourceKey: string,
  sourceCodes: string[],
  signal?: AbortSignal,
): Promise<Concept[]> {
  if (!sourceKey || sourceKey.trim() === '' || sourceKey === 'null' || sourceKey === 'undefined') {
    throw new Error('Invalid vocabulary source. Please select a valid source in Configuration.')
  }

  if (sourceCodes.length === 0) return []

  const raw = await httpPostRead<unknown>(
    `/vocabulary/${sourceKey}/lookup/sourcecodes`,
    sourceCodes,
    { signal },
  )

  const parsed = ConceptSearchResponseSchema.safeParse(raw)
  if (!parsed.success) {
    logger.error('ConceptSearch', 'lookup/sourcecodes validation error', parsed.error)
    throw new Error('Invalid source code lookup response format')
  }

  return parsed.data.map(mapConceptFromAPI)
}

/**
 * Resolve the *source* codes that map to a set of standard concept IDs.
 * Uses `POST /vocabulary/{sourceKey}/lookup/mapped` with a JSON array of concept
 * identifiers — the resolved/included standard concept IDs. Returns the mapped
 * source Concept records (non-standard codes such as ICD10CM, ICD9CM, source
 * SNOMED). Mirrors getConceptsByIds, which uses lookup/identifiers.
 */
export async function getMappedSourceCodes(
  sourceKey: string,
  conceptIds: number[],
  signal?: AbortSignal,
): Promise<Concept[]> {
  if (!sourceKey || sourceKey.trim() === '' || sourceKey === 'null' || sourceKey === 'undefined') {
    throw new Error('Invalid vocabulary source. Please select a valid source in Configuration.')
  }

  if (conceptIds.length === 0) return []

  const raw = await httpPostRead<unknown>(
    `/vocabulary/${sourceKey}/lookup/mapped`,
    conceptIds,
    { signal },
  )

  const parsed = MappedSourceCodeResponseSchema.safeParse(raw)
  if (!parsed.success) {
    logger.error('ConceptSearch', 'lookup/mapped validation error', parsed.error)
    throw new Error('Invalid mapped source code lookup response format')
  }

  return parsed.data.map(item =>
    mapConceptFromAPI({
      ...item,
      CONCEPT_NAME: item.CONCEPT_NAME ?? item.CONCEPT_CODE,
      DOMAIN_ID: item.DOMAIN_ID ?? '',
    })
  )
}

/**
 * Resolve the *standard* concepts a set of (usually non-standard) concept IDs
 * map to, the reverse direction of getMappedSourceCodes. Uses
 * `POST /vocabulary/{sourceKey}/related-standard`, which follows the valid
 * 'Maps to' relationships and reports, per standard concept, which of the
 * requested IDs map to it.
 */
export async function getStandardConceptMappings(
  sourceKey: string,
  conceptIds: number[],
  signal?: AbortSignal,
): Promise<StandardConceptMapping[]> {
  if (!sourceKey || sourceKey.trim() === '' || sourceKey === 'null' || sourceKey === 'undefined') {
    throw new Error('Invalid vocabulary source. Please select a valid source in Configuration.')
  }

  if (conceptIds.length === 0) return []

  const raw = await httpPostRead<unknown>(
    `/vocabulary/${sourceKey}/related-standard`,
    conceptIds,
    { signal },
  )

  const parsed = RelatedStandardResponseSchema.safeParse(raw)
  if (!parsed.success) {
    logger.error('ConceptSearch', 'related-standard validation error', parsed.error)
    throw new Error('Invalid standard concept mapping response format')
  }

  return parsed.data.map(({ mapped_from, ...concept }) => ({
    concept: mapConceptFromAPI(concept),
    mappedFromIds: mapped_from ?? [],
  }))
}

export interface ConceptRecordCounts {
  recordCount: number
  descendantRecordCount: number
  personCount?: number
  descendantPersonCount?: number
}

export async function fetchConceptRecordCounts(
  sourceKey: string,
  conceptIds: number[]
): Promise<Map<number, ConceptRecordCounts>> {
  const recordCountMap = new Map<number, ConceptRecordCounts>()

  if (conceptIds.length === 0) {
    return recordCountMap
  }

  const endpoint = `/cdmresults/${sourceKey}/conceptRecordCount`
  const data = await httpPostRead<ConceptRecordCountResponse>(endpoint, conceptIds)

  for (const entry of data) {
    for (const [conceptIdStr, counts] of Object.entries(entry)) {
      const conceptId = parseInt(conceptIdStr, 10)
      // WebAPI returns only the two record counts when cache.achilles.usePersonCount is off.
      if (Array.isArray(counts) && (counts.length === 2 || counts.length === 4)) {
        recordCountMap.set(conceptId, {
          recordCount: counts[0] ?? 0,
          descendantRecordCount: counts[1] ?? 0,
          personCount: counts[2] ?? undefined,
          descendantPersonCount: counts[3] ?? undefined,
        })
      }
    }
  }

  return recordCountMap
}

export async function getConceptRecordCounts(
  sourceKey: string,
  conceptIds: number[]
): Promise<Map<number, ConceptRecordCounts>> {
  try {
    return await fetchConceptRecordCounts(sourceKey, conceptIds)
  } catch (error) {
    logger.error('ConceptSearch', 'Failed to fetch concept record counts', error)
    return new Map()
  }
}

export async function getRecommendedConcepts(
  sourceKey: string,
  conceptIds: number[]
): Promise<RecommendedConceptsResult> {
  if (conceptIds.length === 0) {
    return { available: true, concepts: [] }
  }

  if (!sourceKey || sourceKey.trim() === '' || sourceKey === 'null' || sourceKey === 'undefined') {
    throw new Error('Invalid vocabulary source. Please select a valid source in Configuration.')
  }

  const endpoint = `/vocabulary/${sourceKey}/lookup/recommended`

  let data: unknown
  try {
    data = await httpPostRead<unknown>(endpoint, conceptIds)
  } catch (error) {
    // 501 = feature unavailable on this WebAPI build, not a real failure.
    if (error instanceof ApiError && error.status === 501) {
      return { available: false, concepts: [] }
    }
    throw error
  }

  const parsed = RecommendedConceptsResponseSchema.safeParse(data)

  if (!parsed.success) {
    logger.error('ConceptSearch', 'Recommended concepts validation error', parsed.error)
    throw new Error('Invalid recommended concepts response format')
  }

  const concepts = parsed.data.map(mapConceptFromAPI)
  return { available: true, concepts }
}

export class NoMatchingConceptError extends Error {
  constructor(public readonly searchTerms: string) {
    super(`No standard concept matches "${searchTerms}"`)
    this.name = 'NoMatchingConceptError'
  }
}

// Domains the Atlas 2.x "recommend" flow searched; the lexical search further
// limits Measurement to lab tests and procedures.
const SEED_CONCEPT_DOMAINS = ['Condition', 'Procedure', 'Drug', 'Measurement']

/**
 * Picks the concept to seed a new concept set from free-text search terms,
 * mirroring Atlas 2.x: a lexical search over standard concepts (the backend
 * returns up to 100, best text match first), then the candidate with the most
 * descendant records in the results source. Ties, including a source with no
 * counts, keep the backend's text-match order. Throws NoMatchingConceptError
 * when nothing matches.
 */
export async function findSeedConceptForSearchTerms(
  vocabularySourceKey: string,
  resultsSourceKey: string,
  searchTerms: string
): Promise<Concept> {
  const search = await searchConcepts(vocabularySourceKey, searchTerms, {
    domain: SEED_CONCEPT_DOMAINS,
    lexical: true,
  })
  if (!search.success) throw search.error

  const candidates = search.data
  if (candidates.length === 0) throw new NoMatchingConceptError(searchTerms)

  const counts = await getConceptRecordCounts(
    resultsSourceKey,
    candidates.map(c => c.conceptId)
  )
  const densityOf = (c: Concept) => counts.get(c.conceptId)?.descendantRecordCount ?? 0

  // Strict ">" keeps the earlier (better text match) candidate on ties.
  return candidates.reduce((best, c) => (densityOf(c) > densityOf(best) ? c : best))
}

export async function compareConceptSets(
  sourceKey: string,
  expression1: ConceptSetExpression,
  expression2: ConceptSetExpression
): Promise<ComparisonResultItem[]> {
  if (!sourceKey || sourceKey.trim() === '' || sourceKey === 'null' || sourceKey === 'undefined') {
    throw new Error('Invalid vocabulary source. Please select a valid source in Configuration.')
  }

  if (expression1.items.length === 0 || expression2.items.length === 0) {
    return []
  }

  const endpoint = `/vocabulary/${sourceKey}/compare`
  const data = await httpPostRead<unknown>(endpoint, [expression1, expression2])
  const parsed = ComparisonResultSchema.safeParse(data)

  if (!parsed.success) {
    logger.error('ConceptSearch', 'Concept set comparison validation error', parsed.error)
    throw new Error('Invalid concept set comparison response format')
  }

  return parsed.data.map(mapComparisonItemFromAPI)
}

export async function resolveConceptSetExpression(
  sourceKey: string,
  expression: ConceptSetExpression,
  signal?: AbortSignal,
): Promise<Concept[]> {
  if (!sourceKey || sourceKey.trim() === '' || sourceKey === 'null' || sourceKey === 'undefined') {
    throw new Error('Invalid vocabulary source. Please select a valid source in Configuration.')
  }

  const ids = await httpPostRead<unknown>(
    `/vocabulary/${sourceKey}/resolveConceptSetExpression`,
    expression,
    { signal },
  )

  if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'number' && Number.isFinite(id))) {
    logger.error('ConceptSearch', 'Invalid resolveConceptSetExpression response', ids)
    throw new Error('Invalid resolveConceptSetExpression response format')
  }

  if (ids.length === 0) return []

  const raw = await httpPostRead<unknown>(
    `/vocabulary/${sourceKey}/lookup/identifiers`,
    ids,
    { signal },
  )

  const parsed = ConceptSearchResponseSchema.safeParse(raw)
  if (!parsed.success) {
    logger.error('ConceptSearch', 'lookup/identifiers validation error', parsed.error)
    throw new Error('Invalid resolveConceptSetExpression response format')
  }

  return parsed.data.map(mapConceptFromAPI)
}
