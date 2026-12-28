/**
 * Concept Set Types
 * OHDSI standardized vocabulary concepts and concept sets
 */
import { z } from 'zod'
import type { Tag } from '@/models/cohort.types'
import { TagSchema } from '@/models/webapi.types'
import { ConceptSchema as CirceConceptSchema } from '@/models/circe-types'

// ============================================================================
// Core Concept Type (standardized from WebAPI UPPERCASE fields to camelCase)
// ============================================================================

export interface Concept {
  conceptId: number
  conceptName: string
  conceptCode: string
  domainId: string // e.g., "Condition", "Drug", "Measurement"
  vocabularyId: string // e.g., "SNOMED", "RxNorm", "LOINC"
  conceptClassId: string // e.g., "Clinical Finding", "Ingredient"
  standardConcept: string | null // "S" = Standard, "C" = Classification, null = Non-standard
  invalidReason: string | null // null = Valid, otherwise invalid
  // Record counts from cdmresults
  recordCount?: number // RC - Record Count
  descendantRecordCount?: number // DRC - Descendant Record Count
  personCount?: number // PC - Person Count
  descendantPersonCount?: number // DPC - Descendant Person Count
  relationships?: string[]
}

// Zod validation schema for Concept
export const ConceptSchema = z.object({
  conceptId: z.number().int().positive(),
  conceptName: z.string().min(1).max(255),
  conceptCode: z.string().min(1),
  domainId: z.string().min(1),
  vocabularyId: z.string().min(1),
  conceptClassId: z.string().min(1),
  standardConcept: z.string().nullable(),
  invalidReason: z.string().nullable(),
})

// Zod validation schema for WebAPI concept search response (UPPERCASE fields)
export const ConceptSearchResponseItemSchema = CirceConceptSchema.extend({
  VALID_START_DATE: z.number(),
  VALID_END_DATE: z.number(),
  RELATIONSHIPS: z.array(z.string()).optional(),
})
export type ConceptSearchResponseItem = z.infer<typeof ConceptSearchResponseItemSchema>

export const ConceptSearchResponseSchema = z.array(ConceptSearchResponseItemSchema)

// lookup/mapped also returns SOURCE_TO_CONCEPT_MAP rows: CONCEPT_ID 0, no
// domain or class, and a name only when the site filled in a description.
export const MappedSourceCodeResponseSchema = z.array(
  ConceptSearchResponseItemSchema.extend({
    CONCEPT_NAME: z.string().nullish(),
    DOMAIN_ID: z.string().nullish(),
    VALID_START_DATE: z.number().nullish(),
    VALID_END_DATE: z.number().nullish(),
  })
)

export type ConceptSearchResponse = z.infer<typeof ConceptSearchResponseSchema>

// related-standard returns each standard concept once, with the ids of the
// requested concepts that map to it. Some WebAPI builds serialise those ids as
// strings (the SQL casts them to VARCHAR), hence the coercion.
export const RelatedStandardResponseSchema = z.array(
  CirceConceptSchema.extend({
    mapped_from: z.array(z.coerce.number()).nullish(),
  })
)

export interface StandardConceptMapping {
  concept: Concept
  mappedFromIds: number[]
}

// WebAPI RecommendedConcept extends the circe Concept, which has no validity
// dates. RELATIONSHIPS holds the concept_recommended.relationship_id of every
// seed concept that led to it, e.g. "Lexical via standard" or "Patient context".
export const RecommendedConceptSchema = ConceptSearchResponseItemSchema.extend({
  VALID_START_DATE: z.number().optional(),
  VALID_END_DATE: z.number().optional(),
  RELATIONSHIPS: z.array(z.string()).default([]),
})
export type RecommendedConcept = z.infer<typeof RecommendedConceptSchema>

export const RecommendedConceptsResponseSchema = z.array(RecommendedConceptSchema)

// ============================================================================
// Concept Set Item (concept with configuration flags)
// ============================================================================

export interface ConceptSetItem {
  conceptId: number
  conceptName: string
  conceptCode: string
  domainId: string
  vocabularyId: string
  conceptClassId: string
  standardConcept: string | null
  invalidReason: string | null
  isExcluded: boolean // Exclude from cohort criteria
  includeDescendants: boolean // Include child concepts in hierarchy
  includeMapped: boolean // Include mapped concepts from other vocabularies
  missingFromVocabulary?: boolean
}

/**
 * A concept the selected vocabulary source does not contain. Items flagged by
 * the concept set loader carry `missingFromVocabulary`; items read back out of
 * a cohort expression lose the flag but keep the empty name the loader gave
 * them, so an unnamed item counts as missing too.
 */
export function isConceptMissing(item: Pick<ConceptSetItem, 'conceptName'> & {
  missingFromVocabulary?: boolean
}): boolean {
  return !!item.missingFromVocabulary || !item.conceptName
}

export type ConceptAddFlags = Partial<
  Pick<ConceptSetItem, 'isExcluded' | 'includeDescendants' | 'includeMapped'>
>

export const ConceptSetItemSchema = z.object({
  conceptId: z.number().int().positive(),
  conceptName: z.string(),
  conceptCode: z.string(),
  domainId: z.string(),
  vocabularyId: z.string(),
  conceptClassId: z.string(),
  standardConcept: z.string().nullable(),
  invalidReason: z.string().nullable(),
  isExcluded: z.boolean().default(false),
  includeDescendants: z.boolean().default(false),
  includeMapped: z.boolean().default(false),
})

// ============================================================================
// Concept Set (named collection of concepts)
// ============================================================================

export interface ConceptSet {
  id?: number | string // Optional for creation, required after save
  name: string
  description?: string // Optional description
  createdDate?: string | number // ISO 8601 datetime or Unix timestamp
  createdBy?: string // Display name, else login
  modifiedDate?: string | number // ISO 8601 datetime or Unix timestamp
  modifiedBy?: string // Display name, else login
  shared?: boolean // Visible to other users
  tags?: Tag[] // Assigned tags (read from WebAPI; synced via separate endpoints)
  items: ConceptSetItem[] // Concepts in this set
}

export const ConceptSetSchema = z.object({
  id: z.union([z.number(), z.string()]).optional(),
  name: z.string().min(1).max(255),
  description: z.string().nullable().optional(),
  createdDate: z.union([z.string(), z.number()]).optional(),
  createdBy: z.string().nullable().optional(),
  modifiedDate: z.union([z.string(), z.number()]).optional(),
  modifiedBy: z.string().nullable().optional(),
  shared: z.boolean().default(false),
  items: z.array(ConceptSetItemSchema).default([]),
})

// ============================================================================
// WebAPI Concept Set Format (for API communication)
// ============================================================================

export interface ConceptSetExpression {
  items: ConceptSetExpressionItem[]
}

export interface ConceptSetExpressionItem {
  concept: {
    CONCEPT_ID: number
    CONCEPT_NAME: string
    CONCEPT_CODE: string
    DOMAIN_ID: string
    VOCABULARY_ID: string
    CONCEPT_CLASS_ID: string
    STANDARD_CONCEPT: string | null
    INVALID_REASON: string | null
  }
  isExcluded: boolean
  includeDescendants: boolean
  includeMapped: boolean
}

// WebAPI response format for concept set list
export const ConceptSetListItemSchema = z.object({
  id: z.number(),
  name: z.string(),
  createdDate: z.union([z.string(), z.number()]).optional(), // Can be timestamp number or ISO string
  createdBy: z
    .union([
      z.string(),
      z.object({
        id: z.number(),
        name: z.string().nullable(),
        login: z.string(),
      }),
    ])
    .optional(),
  modifiedDate: z.union([z.string(), z.number()]).optional(), // Can be timestamp number or ISO string
  modifiedBy: z
    .union([
      z.string(),
      z.object({
        id: z.number(),
        name: z.string().nullable(),
        login: z.string(),
      }),
    ])
    .optional(),
  tags: z.array(TagSchema).optional(),
})

export type ConceptSetListItem = z.infer<typeof ConceptSetListItemSchema>

export const ConceptSetListResponseSchema = z.array(ConceptSetListItemSchema)

// ============================================================================
// UI State Types
// ============================================================================

export interface ConceptSearchOptions {
  query: string
  page: number
  itemsPerPage: number
  sortBy?: string
  sortDesc?: boolean
}

export interface PaginationOptions {
  page: number
  itemsPerPage: number
  sortBy: string[]
  sortDesc: boolean[]
}

// ============================================================================
// Legacy types (for backward compatibility with existing code)
// ============================================================================

// Reference to a concept set (used in cohort events)
export interface ConceptSetReference {
  id: number | string
  name: string
  conceptCount?: number
  items?: ConceptSetItem[] // Full concept set items to embed in cohort definition
}

// ============================================================================
// Concept Set Comparison
// ============================================================================

export interface ComparisonResultItem {
  conceptId: number
  conceptIn1Only: number
  conceptIn2Only: number
  conceptIn1And2: number
  conceptName: string
  conceptCode: string
  conceptClassId: string
  domainId: string
  vocabularyId: string
  standardConcept: string | null
  invalidReason: string | null
  validStartDate: string | number | null
  validEndDate: string | number | null
  nameMismatch: boolean
}

export const ComparisonResultItemSchema = z.object({
  conceptId: z.number(),
  conceptIn1Only: z.number(),
  conceptIn2Only: z.number(),
  conceptIn1And2: z.number(),
  conceptName: z.string(),
  conceptCode: z.string(),
  conceptClassId: z.string(),
  domainId: z.string(),
  vocabularyId: z.string(),
  standardConcept: z
    .string()
    .nullable()
    .optional()
    .transform(v => v ?? null),
  invalidReason: z
    .string()
    .nullable()
    .optional()
    .transform(v => v ?? null),
  validStartDate: z
    .union([z.string(), z.number()])
    .nullable()
    .optional()
    .transform(v => v ?? null),
  validEndDate: z
    .union([z.string(), z.number()])
    .nullable()
    .optional()
    .transform(v => v ?? null),
  nameMismatch: z.boolean().optional().default(false),
})

export const ComparisonResultSchema = z.array(ComparisonResultItemSchema)

export type ComparisonResultResponse = z.infer<typeof ComparisonResultSchema>
