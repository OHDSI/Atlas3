/** WebAPI accepted the metadata, but a subsequent step of the save failed. */
export class ConceptSetCreateError extends Error {
  constructor(readonly createdId: number, readonly cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause))
  }
}
