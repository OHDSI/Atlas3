import { CohortExpressionSchema } from '@/models/circe-types'
import type { PatchOperation } from '@/models/agent.types'

export type { PatchOperation }

export type CohortExpressionValue = ReturnType<typeof CohortExpressionSchema.parse>

export type CheckedExpression = { expression: CohortExpressionValue } | { problem: string }

// The concept fields Circe needs are id, name, domain and vocabulary; the
// codes and captions are what the editor displays. A definition written by
// hand (or by the agent) leaves the captions out, and the schema requiring
// them turned down valid definitions, so fill them in from the fields they
// describe.
export function withConceptDisplayFields(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return raw
  const copy = JSON.parse(JSON.stringify(raw)) as { ConceptSets?: unknown }
  const sets = Array.isArray(copy.ConceptSets) ? copy.ConceptSets : []
  for (const set of sets as Array<{ expression?: { items?: unknown } }>) {
    const items = Array.isArray(set?.expression?.items) ? set.expression!.items as Array<{ concept?: Record<string, unknown> }> : []
    for (const item of items) {
      const c = item?.concept
      if (!c || typeof c !== 'object') continue
      c.CONCEPT_CODE ??= ''
      c.STANDARD_CONCEPT_CAPTION ??=
        c.STANDARD_CONCEPT === 'S' ? 'Standard' : c.STANDARD_CONCEPT === 'C' ? 'Classification' : 'Non-Standard'
      c.INVALID_REASON_CAPTION ??= !c.INVALID_REASON || c.INVALID_REASON === 'V' ? 'Valid' : 'Invalid'
    }
  }
  return copy
}

/**
 * Check a Circe cohort expression before it reaches the editor. Returns it
 * ready to apply, or a short description of what is wrong, which goes back to
 * the agent so it can fix the definition.
 */
export function checkCohortExpression(raw: unknown): CheckedExpression {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { problem: 'expression is missing; pass the Circe CohortExpression object' }
  }
  const filled = withConceptDisplayFields(raw)
  const result = CohortExpressionSchema.safeParse(filled)
  if (!result.success) {
    const issues = result.error.issues.slice(0, 3).map(i => `${i.path.join('.') || '(root)'}: ${i.message}`)
    return { problem: `not a Circe cohort expression — ${issues.join('; ')}` }
  }
  // Validate with the schema, but apply the filled original: z.object strips
  // the keys it does not model, which would silently drop parts of a valid
  // definition (a library phenotype's cdmVersionRange or CensorWindow).
  const expression = filled as CohortExpressionValue
  if (!Array.isArray(expression.ConceptSets)) return { problem: 'ConceptSets must be an array' }
  if (!expression.PrimaryCriteria?.CriteriaList?.length) return { problem: 'PrimaryCriteria.CriteriaList has no entry event' }
  const ids = new Set(expression.ConceptSets.map(s => (s as { id?: unknown }).id))
  const missing = codesetReferences(expression).filter(id => !ids.has(id))
  if (missing.length) {
    return { problem: `criteria refer to concept set id ${[...new Set(missing)].join(', ')}, which ConceptSets does not define` }
  }
  return { expression }
}

// Every CodesetId / DrugCodesetId a criterion points at, anywhere in the tree.
function codesetReferences(node: unknown, out: unknown[] = []): unknown[] {
  if (Array.isArray(node)) {
    for (const n of node) codesetReferences(n, out)
  } else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if ((key === 'CodesetId' || key === 'DrugCodesetId') && value != null) out.push(value)
      else if (key !== 'ConceptSets') codesetReferences(value, out)
    }
  }
  return out
}

// ── JSON Patch (RFC 6902) ────────────────────────────────────────────────────

const OPS = new Set(['add', 'remove', 'replace', 'move', 'copy', 'test'])

/** Read edit_cohort_expression's operations, or say what is wrong with them. */
export function parsePatchOperations(raw: unknown): { operations: PatchOperation[] } | { problem: string } {
  let ops = raw
  if (typeof ops === 'string') {
    try { ops = JSON.parse(ops) } catch { return { problem: 'operations is not valid JSON' } }
  }
  if (!Array.isArray(ops) || ops.length === 0) {
    return { problem: 'operations must be a non-empty array of JSON Patch operations' }
  }
  for (const [i, op] of ops.entries()) {
    const o = op as Partial<PatchOperation> | null
    if (!o || typeof o !== 'object' || !OPS.has(o.op as string)) {
      return { problem: `operation ${i}: op must be one of add, remove, replace, move, copy, test` }
    }
    if (typeof o.path !== 'string' || (o.path !== '' && !o.path.startsWith('/'))) {
      return { problem: `operation ${i}: path must be a JSON Pointer such as /InclusionRules/0` }
    }
    if ((o.op === 'move' || o.op === 'copy') && typeof o.from !== 'string') {
      return { problem: `operation ${i}: ${o.op} needs from` }
    }
    if ((o.op === 'add' || o.op === 'replace' || o.op === 'test') && !('value' in o)) {
      return { problem: `operation ${i}: ${o.op} needs value` }
    }
  }
  return { operations: ops as PatchOperation[] }
}

function pointer(path: string): string[] {
  if (path === '') return []
  return path.slice(1).split('/').map(t => t.replace(/~1/g, '/').replace(/~0/g, '~'))
}

type Container = Record<string, unknown> | unknown[]

function describe(value: unknown): string {
  if (Array.isArray(value)) return `an array of ${value.length}`
  if (value && typeof value === 'object') return `an object with keys ${Object.keys(value).slice(0, 8).join(', ') || '(none)'}`
  return JSON.stringify(value)
}

// Walks to the parent of the last token. Errors name the part of the path that
// does not exist and what is there instead, so the agent can correct the path.
function resolveParent(doc: unknown, tokens: string[], path: string): { parent: Container; key: string } | { problem: string } {
  let node: unknown = doc
  for (let i = 0; i < tokens.length - 1; i++) {
    const t = tokens[i] as string
    const next = Array.isArray(node) ? node[Number(t)] : (node as Record<string, unknown> | null)?.[t]
    if (next === undefined || next === null || typeof next !== 'object') {
      const at = '/' + tokens.slice(0, i).join('/')
      return { problem: `${path}: nothing at "${t}" under ${at === '/' ? 'the root' : at} (it is ${describe(node)})` }
    }
    node = next
  }
  return { parent: node as Container, key: tokens[tokens.length - 1] as string }
}

function arrayIndex(arr: unknown[], key: string, path: string, allowEnd: boolean): number | { problem: string } {
  if (key === '-' && allowEnd) return arr.length
  if (!/^(0|[1-9]\d*)$/.test(key)) return { problem: `${path}: "${key}" is not an array index` }
  const i = Number(key)
  const max = allowEnd ? arr.length : arr.length - 1
  if (i > max) return { problem: `${path}: index ${i} is out of range (the array has ${arr.length} items)` }
  return i
}

function getAt(doc: unknown, path: string): { value: unknown } | { problem: string } {
  const tokens = pointer(path)
  if (!tokens.length) return { value: doc }
  const r = resolveParent(doc, tokens, path)
  if ('problem' in r) return r
  if (Array.isArray(r.parent)) {
    const i = arrayIndex(r.parent, r.key, path, false)
    if (typeof i !== 'number') return i
    return { value: r.parent[i] }
  }
  if (!(r.key in r.parent)) return { problem: `${path}: no "${r.key}" here (it is ${describe(r.parent)})` }
  return { value: r.parent[r.key] }
}

function removeAt(doc: unknown, path: string): { value: unknown } | { problem: string } {
  const tokens = pointer(path)
  if (!tokens.length) return { problem: 'cannot remove the whole expression; use set_cohort_expression to replace it' }
  const r = resolveParent(doc, tokens, path)
  if ('problem' in r) return r
  if (Array.isArray(r.parent)) {
    const i = arrayIndex(r.parent, r.key, path, false)
    if (typeof i !== 'number') return i
    return { value: r.parent.splice(i, 1)[0] }
  }
  if (!(r.key in r.parent)) return { problem: `${path}: no "${r.key}" to remove (it is ${describe(r.parent)})` }
  const value = r.parent[r.key]
  delete r.parent[r.key]
  return { value }
}

function addAt(doc: unknown, path: string, value: unknown, replace: boolean): { doc: unknown } | { problem: string } {
  const tokens = pointer(path)
  if (!tokens.length) return { doc: value }
  const r = resolveParent(doc, tokens, path)
  if ('problem' in r) return r
  if (Array.isArray(r.parent)) {
    const i = arrayIndex(r.parent, r.key, path, !replace)
    if (typeof i !== 'number') return i
    r.parent.splice(i, replace ? 1 : 0, value)
  } else {
    if (replace && !(r.key in r.parent)) return { problem: `${path}: no "${r.key}" to replace (it is ${describe(r.parent)}); use add` }
    r.parent[r.key] = value
  }
  return { doc }
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => deepEqual(x, b[i]))
  }
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  const ka = Object.keys(a), kb = Object.keys(b)
  return ka.length === kb.length && ka.every(k => deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
}

const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)) as T)

/**
 * Apply JSON Patch operations to a copy of `doc`. All or nothing: the first
 * operation that cannot apply stops the patch and is reported by its index.
 */
export function applyJsonPatch(doc: unknown, operations: PatchOperation[]): { doc: unknown } | { problem: string } {
  let current = clone(doc)
  for (const [i, op] of operations.entries()) {
    const fail = (p: string) => ({ problem: `operation ${i} (${op.op} ${op.path}): ${p}` })
    switch (op.op) {
      case 'add':
      case 'replace': {
        const r = addAt(current, op.path, clone(op.value), op.op === 'replace')
        if ('problem' in r) return fail(r.problem)
        current = r.doc
        break
      }
      case 'remove': {
        const r = removeAt(current, op.path)
        if ('problem' in r) return fail(r.problem)
        break
      }
      case 'move':
      case 'copy': {
        if (op.op === 'move' && (op.path + '/').startsWith(op.from! + '/')) return fail('cannot move a value into itself')
        const got = op.op === 'move' ? removeAt(current, op.from!) : getAt(current, op.from!)
        if ('problem' in got) return fail(got.problem)
        const r = addAt(current, op.path, clone(got.value), false)
        if ('problem' in r) return fail(r.problem)
        current = r.doc
        break
      }
      case 'test': {
        const got = getAt(current, op.path)
        if ('problem' in got) return fail(got.problem)
        if (!deepEqual(got.value, op.value)) {
          return fail(`test failed: found ${JSON.stringify(got.value)?.slice(0, 200)}`)
        }
        break
      }
    }
  }
  return { doc: current }
}
