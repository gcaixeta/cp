import { useMemo, useSyncExternalStore } from "react"

const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener("storage", listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", listener)
  }
}

function read(storageKey: string) {
  try {
    return localStorage.getItem(storageKey) ?? "[]"
  } catch {
    return "[]"
  }
}

function parse(stored: string): Set<string> {
  try {
    const marks: unknown = JSON.parse(stored)
    return new Set(Array.isArray(marks) ? marks.map(String) : [])
  } catch {
    return new Set()
  }
}

/** Items ticked off in this browser. Only a personal reminder: nothing is sent to the server. */
export function useMarks(storageKey: string) {
  const stored = useSyncExternalStore(subscribe, () => read(storageKey), () => "[]")
  const marks = useMemo(() => parse(stored), [stored])

  const toggle = (id: string) => {
    const next = new Set(marks)
    if (!next.delete(id)) next.add(id)
    try {
      localStorage.setItem(storageKey, JSON.stringify([...next]))
    } catch {
      return // storage blocked: there is nowhere to keep the mark
    }
    listeners.forEach((listener) => listener())
  }

  return { marks, toggle }
}
