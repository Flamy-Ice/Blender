import type { View } from '../scene/model'
import { viewDirection } from '../scene/camera'

export function viewLabel(view: View) {
  if (!view.ortho) return 'User Perspective'
  const direction = viewDirection(view)
  return direction ? `${direction[0].toUpperCase()}${direction.slice(1)} Orthographic` : 'User Orthographic'
}

export function ScaleReadout({ input, factor }: { input: string; factor: number }) {
  const typed = input.replace(',', '.')
  const computed = Number.isFinite(factor) ? String(Number(factor.toFixed(4))) : '—'
  return <div className="viewport-scale-readout" aria-label="Podgląd skali">
    {['X', 'Y', 'Z'].map((axis, index) => <span key={axis}>
      {index === 0 && 'Scale '}{axis}: {typed
        ? <>[<span className="viewport-scale-entry">{typed}</span>] = {computed}</>
        : factor.toFixed(4)}
    </span>)}
  </div>
}
