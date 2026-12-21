import { useEffect, useState } from 'react'

import type { Dispatch, SetStateAction } from 'react'

type Preference<T> = T extends boolean ? boolean : number

export function useOutputPreference<T extends boolean | number>(
  key: string,
  fallback: T,
): readonly [Preference<T>, Dispatch<SetStateAction<Preference<T>>>] {
  const storageKey = `cfgkit.output.${key}`
  const [value, setValue] = useState<Preference<T>>(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
      if (typeof stored === typeof fallback && (typeof stored !== 'number' || Number.isFinite(stored))) {
        return stored as Preference<T>
      }
    } catch {
      // The preference can still be used for this session.
    }
    return fallback as Preference<T>
  })
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(value))
    } catch {
      // The preference can still be used for this session.
    }
  }, [storageKey, value])
  return [value, setValue] as const
}
