/**
 * schema-walk: unwrapType and walkSchema against the Zod 4 wrapper types.
 *
 * The circe schemas don't currently use `.default()`, `.transform()` or
 * `z.preprocess()`, so these tests are what pins the walker's handling of
 * them. Zod 4 builds both transform and preprocess as a `ZodPipe`, with the
 * structural schema on opposite sides.
 */
import { describe, it, expect } from 'vitest'
import { z } from 'zod'
import { unwrapType, walkSchema } from '@/components/cohort-editor/schema-walk'

const Inner = z.object({ n: z.number() })

describe('unwrapType', () => {
  it('unwraps .transform() to the input schema', () => {
    expect(unwrapType(Inner.transform((v) => v.n))).toBe(Inner)
  })

  it('unwraps z.preprocess() to the output schema', () => {
    expect(unwrapType(z.preprocess((v) => v, Inner))).toBe(Inner)
  })

  it('unwraps .default()', () => {
    expect(unwrapType(Inner.default({ n: 0 }))).toBe(Inner)
  })

  it('unwraps stacked optional, nullable, default and pipe layers', () => {
    const stacked = z.preprocess((v) => v, Inner.default({ n: 0 }).nullable()).optional()
    expect(unwrapType(stacked)).toBe(Inner)
  })

  it('leaves z.lazy wrapped', () => {
    const lazy = z.lazy(() => Inner)
    expect(unwrapType(lazy.optional())).toBe(lazy)
  })
})

describe('walkSchema', () => {
  it('descends through default, transform and preprocess fields', () => {
    const schema = z.object({
      withDefault: z.object({ a: z.string() }).default({ a: '' }),
      transformed: z.object({ b: z.string() }).transform((v) => v.b),
      preprocessed: z.preprocess((v) => v, z.object({ c: z.string() })),
    })
    const fields: string[] = []

    walkSchema(
      schema,
      { withDefault: { a: '1' }, transformed: { b: '2' }, preprocessed: { c: '3' } },
      { field: (_schema, _container, key) => void fields.push(key) },
    )

    expect(fields).toEqual(['withDefault', 'a', 'transformed', 'b', 'preprocessed', 'c'])
  })

  it('hands the field visitor the unwrapped schema', () => {
    const element = z.number()
    const seen: z.ZodTypeAny[] = []

    walkSchema(
      z.object({ ids: z.array(element).default([]) }),
      { ids: [1] },
      { field: (fieldSchema) => void seen.push(fieldSchema) },
    )

    expect(seen).toHaveLength(1)
    expect(seen[0]).toBeInstanceOf(z.ZodArray)
    expect((seen[0] as z.ZodArray<z.ZodNumber>).element).toBe(element)
  })
})
