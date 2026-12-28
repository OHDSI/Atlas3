import { getAppConfig } from '@/config/app-config.loader'

const PERSON_COUNT_KEYS = new Set(['personCount', 'descendantPersonCount'])

export function personCountsEnabled(): boolean {
  return getAppConfig().enablePersonCount
}

export function withoutDisabledPersonCounts<T extends { key: string }>(columns: T[]): T[] {
  return personCountsEnabled() ? columns : columns.filter(column => !PERSON_COUNT_KEYS.has(column.key))
}
