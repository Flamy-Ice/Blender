import { useState } from 'react'
import { Box, Camera, ChevronDown, Circle, Clock3, Eye, Layers3, Lightbulb, Play, Settings2 } from 'lucide-react'
import { geometrySnapTargets, type GeometrySnapTarget } from '../simulator/scene/types'
import type { Region, SnapTargetOption } from './question'
import { shuffle } from './session'
import { useExerciseDraft, useSaveExerciseDraft } from './exercise-draft'
import { SceneDrawing } from '../simulator/scene/scene-drawing'
import { shapes, type Shape } from '../simulator/scene/meshes'
import type { Body } from '../simulator/scene/model'

const demoBodies: Body[] = [{ id: 1, shape: 'Cube', name: 'Cube', x: 0, y: 0, scale: 1, selected: true }]
const sketchLabels: Record<Region, string> = {
  workspaces: 'Górny pasek zakładek', viewport: 'Duży obszar w środku',
  outliner: 'Prawy górny panel', properties: 'Prawy dolny panel', timeline: 'Dolny obszar pod sceną',
}

export function InterfaceExercise({ draftId, target, done, onCheck }: { draftId: string; target: Region; done: boolean; onCheck: (correct: boolean) => void }) {
  const restored = useExerciseDraft<Region | null>(draftId, () => null)
  const [picked, setPicked] = useState(restored)
  useSaveExerciseDraft(draftId, picked)
  function button(region: Region, children: React.ReactNode) {
    const feedback = done ? (region === target ? 'region-right' : region === picked ? 'region-wrong' : '') : ''
    return <button className={`sketch-region sketch-${region} ${feedback}`} aria-label={sketchLabels[region]} disabled={done}
      onClick={() => { setPicked(region); onCheck(region === target) }}>{children}</button>
  }
  return <div className="interface-sketch" aria-label="Schemat interfejsu do ćwiczenia">
    {button('workspaces', <><strong>Layout</strong><span>Modeling</span><span>Sculpting</span><span>Shading</span><span>Animation</span></>)}
    {button('viewport', <><div className="sketch-tools"><span>Object Mode <ChevronDown size={10} /></span><span>View</span><span>Select</span><span>Add</span></div>
      <SceneDrawing bodies={demoBodies} grid label="Podgląd kostki na siatce" className="sketch-canvas" /></>)}
    {button('outliner', <><strong><Layers3 size={13} /> Scene Collection</strong><span><Camera size={13} /> Camera <Eye size={12} /></span>
      <span><Box size={13} /> Cube <Eye size={12} /></span><span><Lightbulb size={13} /> Light <Eye size={12} /></span></>)}
    {button('properties', <><strong><Settings2 size={13} /> Transform</strong><span>Location <b>0.0 m</b></span><span>Rotation <b>0°</b></span><span>Scale <b>1.000</b></span></>)}
    {button('timeline', <><span><Clock3 size={13} /> Playback</span><Play size={13} /><div className="sketch-frames"><span>1</span><span>20</span><span>40</span><span>60</span><span>80</span></div></>)}
  </div>
}

export function MatchExercise({ draftId, done, onCheck }: { draftId: string; done: boolean; onCheck: (correct: boolean) => void }) {
  const restored = useExerciseDraft(draftId, () => ({
    available: shuffle(shapes), models: shuffle(shapes),
    assignments: {} as Partial<Record<Shape, Shape>>, selected: null as Shape | null,
  }))
  const { available, models } = restored
  const [assignments, setAssignments] = useState(restored.assignments)
  const [selected, setSelected] = useState(restored.selected)
  useSaveExerciseDraft(draftId, { available, models, assignments, selected })
  const used = Object.values(assignments)

  function place(model: Shape, label: Shape) {
    if (done) return
    const next = Object.fromEntries(Object.entries(assignments).filter(([, value]) => value !== label))
    setAssignments({ ...next, [model]: label })
    setSelected(null)
  }

  return <div className="match-exercise">
    <p>Przeciągnij nazwę na model albo kliknij nazwę, a potem model. Kliknięcie przypisanej nazwy pozwala ją przenieść.</p>
    {!done && <div className="match-labels" aria-label="Nazwy brył">
      {available.filter(label => !used.includes(label)).map(label => <button key={label} className="button secondary" draggable
        onDragStart={event => event.dataTransfer.setData('text/plain', label)}
        aria-pressed={selected === label} onClick={() => setSelected(selected === label ? null : label)}>{label}</button>)}
    </div>}
    <div className="match-models">{models.map((model, index) => {
      const label = assignments[model]
      return <button key={model} className={`match-model ${done ? (label === model ? 'region-right' : 'region-wrong') : ''}`}
        aria-label={`Bryła ${index + 1}${label ? `, przypisano ${label}` : ''}`} disabled={done}
        onDragOver={event => event.preventDefault()} onDrop={event => {
          event.preventDefault()
          const value = shapes.find(shape => shape === event.dataTransfer.getData('text/plain'))
          if (value) place(model, value)
        }}
        onClick={() => {
          if (selected) place(model, selected)
          else if (label) { setAssignments({ ...assignments, [model]: undefined }); setSelected(label) }
        }}>
        <SceneDrawing bodies={[{ id: 1, shape: model, name: '', x: 0, y: 0, scale: 1, selected: false }]}
          view={{ azimuth: 0.62, elevation: 0.37, distance: 4.7, x: 0, y: 0.65, z: 0, ortho: true }} label={`Bryła ${index + 1}`} className="match-canvas" />
        <span draggable={Boolean(label && !done)} onDragStart={event => { if (label) event.dataTransfer.setData('text/plain', label) }}>
          {done ? model : label ?? 'Przypisz nazwę'}
        </span>
      </button>
    })}</div>
    {!done && <button className="button primary" disabled={models.some(model => !assignments[model])}
      onClick={() => onCheck(models.every(model => assignments[model] === model))}>Sprawdź dopasowanie</button>}
  </div>
}

const axisNames: Record<string, string> = { red: 'czerwony', green: 'zielony', blue: 'niebieski' }
export function AxisOption({ colors }: { colors: readonly string[] }) {
  return <span className="axis-option">{colors.map((color, index) => <span key={index} data-axis-color={color}>
    {['X', 'Y', 'Z'][index]}
    <span className="sr-only"> {axisNames[color]}</span>
  </span>)}</span>
}

const highlightedElement: Record<GeometrySnapTarget, string> = {
  Vertex: 'Wyróżniony wierzchołek.', Edge: 'Wyróżniona krawędź.', Face: 'Wyróżniona powierzchnia.',
}

export function SnapTargetAnswer({ targets }: SnapTargetOption) {
  return <span className="snap-target-answer">{geometrySnapTargets.map((element, index) => <span key={element}>
    <span className="snap-target-shape" data-element={element} aria-hidden="true" />
    <span className="sr-only">{highlightedElement[element]} </span><span>{targets[index]}</span>
  </span>)}</span>
}
