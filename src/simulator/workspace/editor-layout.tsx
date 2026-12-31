import type { ReactNode } from 'react'
import { SlidersHorizontal } from 'lucide-react'

export function SimulatorWorkspace({ children, outliner }: { children: ReactNode; outliner: ReactNode }) {
  return <div className="simulator-workspace">
    <div className="simulator-viewport">{children}</div>
    {outliner}
    <section className="simulator-editor simulator-properties" aria-labelledby="simulator-properties-title">
      <h2 id="simulator-properties-title"><SlidersHorizontal size={14} aria-hidden="true" /> Properties</h2>
      <p>Miejsce na ustawienia sceny i obiektów</p>
    </section>
  </div>
}
