import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { effectScope } from 'vue'
import { usePathwayBuilder } from '@/composables/usePathwayBuilder'
import { usePathwayStore } from '@/stores/pathway'
import { STORAGE_KEY_PATHWAY_DRAFT } from '@/models/pathway.types'

const push = vi.fn()
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }))

// Keep the store, service, schema and HTTP serialization real. Control exactly
// when WebAPI replies, without sleeping or assuming a particular network speed.
const request = vi.fn<typeof fetch>()
function holdResponse() {
  let reply!: (response: Response) => void
  const pending = new Promise<Response>(resolve => { reply = resolve })
  request.mockReturnValueOnce(pending)
  return (body: unknown, status = 200) => reply(Response.json(body, { status }))
}

function payload(index = 0) {
  return JSON.parse(String(request.mock.calls[index]![1]!.body))
}

function editor(id?: number) {
  const store = usePathwayStore()
  store.createNewPathway()
  if (id) store.currentPathway!.id = id
  store.updateMeta({ name: 'Treatment sequence' })
  store.addTargetCohort({ id: 11, name: 'Target' })
  store.addEventCohort({ id: 22, name: 'First drug', code: 7 })
  store.saveToDraft()
  return { store, ...usePathwayBuilder() }
}

beforeEach(() => {
  setActivePinia(createPinia())
  request.mockReset()
  push.mockReset()
  vi.stubGlobal('fetch', request)
})

afterEach(() => {
  vi.unstubAllGlobals()
  sessionStorage.removeItem(STORAGE_KEY_PATHWAY_DRAFT)
})

describe('Pathway save workflow', () => {
  it('blocks ordinary saves while previewing a historical version', async () => {
    const { store, save } = editor(41)
    store.previewVersion = { version: 1, assetId: 41, createdDate: 100, archived: false }
    expect(await save()).toBeNull()
    expect(request).not.toHaveBeenCalled()
    expect(store.isPreviewMode).toBe(true)
  })

  it('never sends an invalid design and saves it once corrected', async () => {
    const { store, save } = editor(41)
    store.removeTargetCohort(11)
    expect(await save()).toBeNull()
    expect(request).not.toHaveBeenCalled()
    expect(store.validationErrors).toContainEqual(expect.objectContaining({ field: 'targetCohorts' }))
    store.addTargetCohort({ id: 15, name: 'Replacement' })
    request.mockResolvedValueOnce(Response.json(store.currentPathway))
    await save()
    expect(payload().targetCohorts).toEqual([{ id: 15, name: 'Replacement' }])
    expect(store.canGenerate).toBe(true)
  })

  it('does not navigate back to a closed editor when a create finishes', async () => {
    const scope = effectScope()
    const { save } = scope.run(() => editor())!
    const reply = holdResponse()
    const pending = save()
    await vi.waitFor(() => expect(request).toHaveBeenCalled())
    scope.stop()
    reply({ ...payload(), id: 10 })
    expect(await pending).toBeNull()
    expect(push).not.toHaveBeenCalled()
  })

  it('does not submit a replacement draft after validation yields', async () => {
    const { store, save } = editor()
    const pending = save()
    store.createNewPathway()
    expect(await pending).toBeNull()
    expect(request).not.toHaveBeenCalled()
  })

  it('keeps edits made during a PUT recoverable and blocks generation until saved', async () => {
    const { store, save } = editor(41)
    const reply = holdResponse()
    const pending = save()
    await vi.waitFor(() => expect(request).toHaveBeenCalled())
    expect(request).toHaveBeenCalledWith(expect.stringMatching(/\/pathway-analysis\/41$/), expect.objectContaining({ method: 'PUT' }))
    expect(payload().eventCohorts).toEqual([{ id: 22, name: 'First drug', code: 7 }])

    store.renameEventCohort(22, 'Revised drug')
    store.updateDesign({ maxDepth: 8 })
    store.updateMeta({ description: 'New note' })
    reply({ ...payload(), hashCode: 123 })
    await pending

    expect(store.canGenerate).toBe(false)
    expect(store.canSave).toBe(true)
    const edits = {
      id: 41, hashCode: 123, description: 'New note', maxDepth: 8,
      eventCohorts: [{ id: 22, name: 'Revised drug', code: 7 }],
    }
    expect(store.currentPathway).toMatchObject(edits)
    const recovered = usePathwayStore(createPinia())
    expect(recovered.restoreFromDraft()).toBe(true)
    expect(recovered.currentPathway).toMatchObject(edits)

    request.mockImplementationOnce(async (_, init) => Response.json(JSON.parse(String(init?.body))))
    await save()
    expect(payload(1)).toMatchObject(edits)
    expect(store.canGenerate).toBe(true)
    expect(store.isDirty).toBe(false)
    expect(recovered.restoreFromDraft()).toBe(false)
  })

  it('sends one POST for a double click and uses the assigned id for subsequent edits', async () => {
    const { store, save } = editor()
    const reply = holdResponse()
    const first = save()
    const second = save()
    await vi.waitFor(() => expect(request).toHaveBeenCalled())
    expect(request).toHaveBeenCalledTimes(1)
    expect(request).toHaveBeenCalledWith(expect.stringMatching(/\/pathway-analysis$/), expect.objectContaining({ method: 'POST' }))
    store.updateMeta({ name: 'Updated while creating' })
    reply({ ...payload(), id: 71 })
    await Promise.all([first, second])
    expect(store.currentPathway).toMatchObject({ id: 71, name: 'Updated while creating' })
    expect(store.isDirty).toBe(true)
    expect(push).not.toHaveBeenCalled()

    request.mockImplementationOnce(async (_, init) => Response.json(JSON.parse(String(init?.body))))
    await save()
    expect(request).toHaveBeenLastCalledWith(expect.stringMatching(/\/pathway-analysis\/71$/), expect.objectContaining({ method: 'PUT' }))
    expect(payload(1).name).toBe('Updated while creating')
    expect(push).toHaveBeenCalledExactlyOnceWith('/pathways/71')
  })

  it('ignores a late create response after a different draft is opened', async () => {
    const { store, save, feedback } = editor()
    const reply = holdResponse()
    const pending = save()
    await vi.waitFor(() => expect(request).toHaveBeenCalled())
    store.createNewPathway()
    store.updateMeta({ name: 'Other draft' })
    store.saveToDraft()
    reply({ ...payload(), id: 33 })
    expect(await pending).toBeNull()
    expect(store.currentPathway?.name).toBe('Other draft')
    expect(store.isDirty).toBe(true)
    expect(store.restoreFromDraft()).toBe(true)
    expect(store.currentPathway?.name).toBe('Other draft')
    expect(push).not.toHaveBeenCalled()
    expect(feedback.value).toBeNull()
  })

  it.each([
    [500, { message: 'Write failed' }],
    [200, { name: 'Missing id' }],
    [200, { id: 41, name: 'Broken DTO', eventCohorts: 'invalid' }],
    [200, { id: 19, name: 'Different pathway' }],
  ] as const)('keeps the draft and permits retry after %i %j', async (status, body) => {
    const { store, save, feedback } = editor(41)
    request.mockResolvedValueOnce(Response.json(body, { status }))
    expect(await save()).toBeNull()
    expect(request).toHaveBeenCalledTimes(1)
    expect(feedback.value?.color).toBe('error')
    expect(store.canSave).toBe(true)
    expect(store.currentPathway?.id).toBe(41)
    expect(sessionStorage.getItem(STORAGE_KEY_PATHWAY_DRAFT)).not.toBeNull()

    request.mockResolvedValueOnce(Response.json({ ...store.currentPathway, hashCode: 42 }))
    await save()
    expect(store.currentPathway?.hashCode).toBe(42)
    expect(store.canSave).toBe(false)
    expect(sessionStorage.getItem(STORAGE_KEY_PATHWAY_DRAFT)).toBeNull()
  })
})
