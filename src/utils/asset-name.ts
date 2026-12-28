/** WebAPI stores the name of every design in a varchar(255). */
export const MAX_NAME_LENGTH = 255

export function isNameTooLong(name: string | null | undefined): boolean {
  return (name?.length ?? 0) > MAX_NAME_LENGTH
}

/** Appends a suffix such as " (copy)", shortening the name when both do not fit. */
export function withNameSuffix(name: string, suffix: string): string {
  return name.slice(0, MAX_NAME_LENGTH - suffix.length) + suffix
}
