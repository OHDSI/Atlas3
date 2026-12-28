export type StrategusCohortProblem = 'invalidJson' | 'notAnObject'

export interface StrategusCohort {
  cohortId: number | null
  cohortName: string
  expression: Record<string, unknown> | null
  problem: StrategusCohortProblem | null
}

export interface StrategusExtraction {
  cohorts: StrategusCohort[]
  subsetDefinitionCount: number
}

const SPECIFICATION_KEYS = ['sharedResources', 'moduleSpecifications']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseJson(text: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(text) }
  } catch {
    return { ok: false }
  }
}

function readCohortId(holder: Record<string, unknown>): number | null {
  const raw = holder.cohortId ?? holder.id
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw
  if (typeof raw === 'string' && raw.trim() !== '' && Number.isFinite(Number(raw))) return Number(raw)
  return null
}

function readCohortName(holder: Record<string, unknown>): string {
  const raw = holder.cohortName ?? holder.name
  return typeof raw === 'string' ? raw.trim() : ''
}

function readCohort(holder: Record<string, unknown>): { cohort: StrategusCohort; content: string } {
  const base = { cohortId: readCohortId(holder), cohortName: readCohortName(holder) }
  const raw = holder.cohortDefinition

  let value: unknown = raw
  if (typeof raw === 'string') {
    const parsed = parseJson(raw)
    if (!parsed.ok) {
      return { cohort: { ...base, expression: null, problem: 'invalidJson' }, content: raw }
    }
    value = parsed.value
  }

  if (!isRecord(value)) {
    return {
      cohort: { ...base, expression: null, problem: 'notAnObject' },
      content: JSON.stringify(value) ?? '',
    }
  }
  return { cohort: { ...base, expression: value, problem: null }, content: JSON.stringify(value) }
}

function countSubsetDefinitions(value: unknown): number {
  let resolved = value
  if (typeof value === 'string') {
    const parsed = parseJson(value)
    resolved = parsed.ok ? parsed.value : value
  }
  if (Array.isArray(resolved)) return resolved.length
  return resolved === null || resolved === undefined ? 0 : 1
}

/**
 * Whether a parsed JSON document is a Strategus analysis specification rather
 * than a single cohort expression.
 */
export function isStrategusSpecification(document: unknown): boolean {
  return readStrategusSpecification(document) !== null
}

/**
 * The cohort definitions of a Strategus analysis specification, or null when
 * the document is not one.
 */
export function readStrategusSpecification(document: unknown): StrategusExtraction | null {
  if (!isRecord(document)) return null
  const extraction = extractStrategusCohorts(document)
  const hasSections = SPECIFICATION_KEYS.some((key) => Array.isArray(document[key]))
  return hasSections || extraction.cohorts.length > 0 ? extraction : null
}

/**
 * Collects every cohort definition embedded in a Strategus analysis
 * specification. Strategus stores each one as a JSON-encoded string under
 * `cohortDefinition`, normally in `sharedResources[].cohortDefinitions[]`, but
 * the whole document is walked so other placements are found as well.
 */
export function extractStrategusCohorts(document: unknown): StrategusExtraction {
  const cohorts: StrategusCohort[] = []
  const seen = new Set<string>()
  let subsetDefinitionCount = 0

  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      node.forEach(visit)
      return
    }
    if (!isRecord(node)) return

    if (node.cohortDefinition !== undefined && node.cohortDefinition !== null) {
      const { cohort, content } = readCohort(node)
      const key = JSON.stringify([cohort.cohortId, cohort.cohortName, content])
      if (!seen.has(key)) {
        seen.add(key)
        cohorts.push(cohort)
      }
    }

    for (const [key, child] of Object.entries(node)) {
      // Subset definitions describe operators applied to a cohort, not a CIRCE
      // expression, and the expression itself has nothing further to extract.
      if (key === 'subsetDefs') subsetDefinitionCount += countSubsetDefinitions(child)
      else if (key !== 'cohortDefinition') visit(child)
    }
  }

  visit(document)
  return { cohorts, subsetDefinitionCount }
}
