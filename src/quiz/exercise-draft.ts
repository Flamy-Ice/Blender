import { useLayoutEffect, useState } from 'react'

const storageKey = 'blender-na-pamiec-exercise-v1'

export function useExerciseDraft<T>(id: string, initial: () => T, restore = true) {
  const [draft] = useState(() => {
    if (!restore) return initial()
    try {
      const saved = localStorage.getItem(storageKey)
      const record = saved ? JSON.parse(saved) as { id: string; draft: T } : null
      if (record?.id === id && record.draft !== undefined) return record.draft
    } catch { /* Start the exercise normally when storage is unavailable. */ }
    return initial()
  })
  return draft
}

export function useSaveExerciseDraft<T>(id: string, draft: T) {
  useLayoutEffect(() => {
    function save() {
      try { localStorage.setItem(storageKey, JSON.stringify({ id, draft })) }
      catch { /* The session remains usable when storage is unavailable. */ }
    }
    const timer = window.setTimeout(save, 180)
    function saveWhenHidden() {
      if (document.visibilityState === 'hidden') save()
    }
    window.addEventListener('pagehide', save)
    document.addEventListener('visibilitychange', saveWhenHidden)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('pagehide', save)
      document.removeEventListener('visibilitychange', saveWhenHidden)
    }
  }, [id, draft])
}
