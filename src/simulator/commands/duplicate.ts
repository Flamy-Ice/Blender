import type { Body } from '../scene/model'

export function bodiesWithCopies(bodies: Body[], copies?: Body[]) {
  return copies ? [...bodies.map(body => body.selected ? { ...body, selected: false } : body), ...copies] : bodies
}

export function nextObjectName(name: string, used: Set<string>, duplicate = false) {
  if (!duplicate && !used.has(name)) {
    used.add(name)
    return name
  }
  const base = name.replace(/\.\d{3,}$/, '')
  let suffix = 1
  let candidate = `${base}.001`
  while (used.has(candidate)) {
    suffix++
    candidate = `${base}.${String(suffix).padStart(3, '0')}`
  }
  used.add(candidate)
  return candidate
}

export function duplicateSelectedObjects(bodies: readonly Body[], firstId: number) {
  const names = new Set(bodies.map(body => body.name))
  const copies = bodies.filter(body => body.selected).map((body, index) => ({
    ...structuredClone(body), id: firstId + index, name: nextObjectName(body.name, names, true), sourceId: body.id,
  }))
  return { copies, nextId: firstId + copies.length }
}
