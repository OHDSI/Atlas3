/**
 * Unit tests for the small CSV helper used by the characterization results
 * viewer. Covers RFC 4180 escaping, the columnar getter form, and the
 * browser-download trigger (incl. the no-DOM short-circuit).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { arrayToCsv, downloadBlob, downloadCsv, neutralizeCsvFormula } from '@/utils/csv'

describe('arrayToCsv', () => {
  it('renders header + body with the given column order', () => {
    const csv = arrayToCsv(
      [
        { id: 1, name: 'Alice' },
        { id: 2, name: 'Bob' },
      ],
      [
        { key: 'id', label: 'ID' },
        { key: 'name', label: 'Name' },
      ]
    )
    expect(csv).toBe('ID,Name\r\n1,Alice\r\n2,Bob')
  })

  it('quotes cells containing commas, quotes, or newlines and doubles embedded quotes', () => {
    const csv = arrayToCsv(
      [{ a: 'plain', b: 'has,comma', c: 'has "quote"', d: 'line\nbreak' }],
      [
        { key: 'a', label: 'A' },
        { key: 'b', label: 'B' },
        { key: 'c', label: 'C' },
        { key: 'd', label: 'D' },
      ]
    )
    expect(csv).toContain('plain,"has,comma","has ""quote""","line\nbreak"')
  })

  it('emits empty cells for null and undefined', () => {
    const csv = arrayToCsv(
      [{ a: null, b: undefined, c: 0 }],
      [
        { key: 'a', label: 'A' },
        { key: 'b', label: 'B' },
        { key: 'c', label: 'C' },
      ]
    )
    expect(csv).toBe('A,B,C\r\n,,0')
  })

  it('supports a function-form column getter', () => {
    const csv = arrayToCsv(
      [{ first: 'Ada', last: 'Lovelace' }],
      [{ key: (row) => `${row.first} ${row.last}`, label: 'Full name' }]
    )
    expect(csv).toBe('Full name\r\nAda Lovelace')
  })
})

describe('downloadCsv', () => {
  let createObjectURL: ReturnType<typeof vi.fn>
  let revokeObjectURL: ReturnType<typeof vi.fn>

  beforeEach(() => {
    createObjectURL = vi.fn(() => 'blob:mock')
    revokeObjectURL = vi.fn()
    // jsdom's URL doesn't implement createObjectURL; stub the methods.
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true })
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('creates a Blob URL, clicks an anchor, then revokes the URL', () => {
    const clickSpy = vi.fn()
    const originalCreate = document.createElement.bind(document)
    const createSpy = vi
      .spyOn(document, 'createElement')
      .mockImplementation((tag: string) => {
        const el = originalCreate(tag)
        if (tag === 'a') {
          (el as HTMLAnchorElement).click = clickSpy
        }
        return el
      })

    downloadCsv('report.csv', 'a,b\r\n1,2')

    expect(createObjectURL).toHaveBeenCalledOnce()
    expect(clickSpy).toHaveBeenCalledOnce()
    expect(revokeObjectURL).toHaveBeenCalledOnce()
    createSpy.mockRestore()
  })

  it('logs and swallows errors instead of throwing', () => {
    createObjectURL.mockImplementation(() => {
      throw new Error('blob unavailable')
    })
    expect(() => downloadCsv('x.csv', 'a')).not.toThrow()
  })

  it('downloads an arbitrary blob under the given file name', () => {
    const anchors: HTMLAnchorElement[] = []
    const originalCreate = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const el = originalCreate(tag)
      if (tag === 'a') {
        (el as HTMLAnchorElement).click = vi.fn()
        anchors.push(el as HTMLAnchorElement)
      }
      return el
    })
    const zip = new Blob(['PK'], { type: 'application/octet-stream' })

    downloadBlob('cohortdefinition-conceptsets-7.zip', zip)

    expect(createObjectURL).toHaveBeenCalledWith(zip)
    expect(anchors[0]?.download).toBe('cohortdefinition-conceptsets-7.zip')
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock')
  })
})

describe('CSV formula injection (CWE-1236)', () => {
  it.each(['=HYPERLINK("http://x","y")', '+cmd|/C calc', '-2+3', '@SUM(A1)', '\tx', '\rx'])(
    'prefixes formula-like text %j with a quote',
    value => {
      expect(neutralizeCsvFormula(value)).toBe(`'${value}`)
    }
  )

  it.each(['-1.5', '+3e2', '-.5', '42', '-', 'abc', '1-2', ''])(
    'leaves numbers and plain text %j untouched',
    value => {
      expect(neutralizeCsvFormula(value)).toBe(value)
    }
  )

  it('neutralizes user-authored cells in arrayToCsv output', () => {
    const csv = arrayToCsv([{ name: '=1+1', n: -3 }], [
      { key: 'name', label: 'Name' },
      { key: 'n', label: 'N' },
    ])
    expect(csv).toBe("Name,N\r\n'=1+1,-3")
  })
})
