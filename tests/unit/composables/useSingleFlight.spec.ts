import { describe, it, expect, vi } from 'vitest'
import { useSingleFlight } from '@/composables/useSingleFlight'

describe('useSingleFlight', () => {
  it('drops calls made while one is running and accepts the next afterwards', async () => {
    let finish = () => {}
    const action = vi.fn((_id: number) => new Promise<void>(resolve => { finish = resolve }))
    const { run, pending } = useSingleFlight(action)

    const first = run(1)
    await run(2)
    expect(pending.value).toBe(true)
    expect(action).toHaveBeenCalledTimes(1)

    finish()
    await first
    expect(pending.value).toBe(false)

    void run(3)
    expect(action).toHaveBeenLastCalledWith(3)
  })

  it('accepts calls again after a failure', async () => {
    const action = vi.fn().mockRejectedValueOnce(new Error('failed')).mockResolvedValue(undefined)
    const { run, pending } = useSingleFlight(action)

    await expect(run()).rejects.toThrow('failed')
    expect(pending.value).toBe(false)
    await run()
    expect(action).toHaveBeenCalledTimes(2)
  })
})
