import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useIsPresent } from 'motion/react'
import { Box, ChevronDown, ChevronRight, Circle, CircleDot, Crosshair, Grid2X2, Grid3X3, Layers, Magnet, Minus, Move, MousePointer2, Rotate3D, RotateCcw, Scaling, Square, SquareDashed, SquaresIntersect } from 'lucide-react'
import {
  bodyDimensions, bodyHeight, bodyScreenPosition, bodyTransformValues, meshScreenVertices, meshPointAxisDistance, meshPointViewOffset,
  addMeshPrimitive, axisDirection, changeBodyOrigin, clearBodyTransform, closestMeshPoint, defaultView, deleteMeshElements, frameBodies,
  meshPointPosition, meshVertexIds, moveBodyOrigin, moveMeshPoint,
  offsetMeshPoint, panView, pickMeshElement, rotateBody, scaleBody, scaleBodyDimension, scaleMeshVertices, SceneDrawing, shapes,
  snapPointAtPointer, snapPointContactsHit, viewportGridSpacing, type Body, type Shape, type SnapHit, type VertexOffset, type View,
} from './scene-drawing'
import {
  geometrySnapTargets, meshSelectionModes, precisionTask, type Action, type MeshSelectionMode, type MoveAxis, type OriginCommand,
  type SceneGoal, type SnapTarget, type TransformOrientation, type TransformProperty,
} from './questions'
import { useExerciseDraft, useSaveExerciseDraft } from './exercise-draft'

function ViewAxes({ view }: { view: View }) {
  const { azimuth, elevation } = view
  const axes = [
    { name: 'X', x: Math.cos(azimuth), y: Math.sin(azimuth) * Math.sin(elevation), depth: Math.sin(azimuth) * Math.cos(elevation) },
    { name: 'Y', x: Math.sin(azimuth), y: -Math.cos(azimuth) * Math.sin(elevation), depth: -Math.cos(azimuth) * Math.cos(elevation) },
    { name: 'Z', x: 0, y: -Math.cos(elevation), depth: Math.sin(elevation) },
  ]
  return <div className="viewport-axes" aria-hidden="true">
    {axes.sort((a, b) => a.depth - b.depth).map(({ name, x, y }) => {
      const length = Math.hypot(x, y) * 23
      return <div key={name} data-axis={name}>
        <i style={{ width: length, rotate: `${Math.atan2(y, x)}rad` }} />
        <span style={{ left: 30 + x * 23, top: 30 + y * 23 }}>{name}</span>
      </div>
    })}
  </div>
}

function viewLabel(view: View) {
  if (!view.ortho) return 'User Perspective'
  if (view.elevation > 1.55) return 'Top Orthographic'
  if (view.elevation === 0 && view.azimuth === 0) return 'Front Orthographic'
  if (view.elevation === 0 && view.azimuth === Math.PI / 2) return 'Right Orthographic'
  return 'User Orthographic'
}

function ScaleReadout({ input, factor }: { input: string; factor: number }) {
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

const axes = ['X', 'Y', 'Z'] as const

function itemTransforms(body: Body) {
  const { scale, rotation } = bodyTransformValues(body)
  return {
    location: { label: 'Location', values: [body.x, -body.y, bodyHeight(body)].map(value => `${value.toFixed(2)} m`) },
    rotation: { label: 'Rotation', values: rotation.map(value => `${Number(value.toFixed(2))}°`) },
    scale: { label: 'Scale', values: scale.map(value => value.toFixed(2)) },
    dimensions: { label: 'Dimensions', values: bodyDimensions(body, scale).map(value => `${value.toFixed(2)} m`) },
  }
}

function ItemPanel({ selected, propertyInView, onSetDimension, dimensionsLocked }: {
  selected?: Body; propertyInView?: keyof ReturnType<typeof itemTransforms>
  onSetDimension?: (axis: MoveAxis, input: string) => boolean; dimensionsLocked?: boolean
}) {
  const contentRef = useRef<HTMLDivElement>(null)
  const rowRef = useRef<HTMLDivElement>(null)
  const hasSelection = Boolean(selected)
  useLayoutEffect(() => {
    const content = contentRef.current
    const row = rowRef.current
    if (content && row) {
      const clipped = row.getBoundingClientRect().bottom - content.getBoundingClientRect().bottom
      if (clipped > 0) content.scrollTop += clipped
    }
  }, [hasSelection, propertyInView])

  const transforms = selected ? Object.entries(itemTransforms(selected)) : []
  return <aside className="practice-item" aria-label="Panel Item">
    <div className="viewport-item-content" ref={contentRef}>
      <strong><ChevronDown size={12} aria-hidden="true" /> Transform</strong>
      {selected ? <dl>{transforms.map(([property, { label, values }]) => <div key={property} data-transform-property={property}
        ref={property === propertyInView ? rowRef : undefined}>
        <dt>{label}</dt>
        <dd>{values.map((value, index) => {
          const axis = axes[index]
          return <span key={axis}><b>{axis}</b>{property === 'dimensions' && onSetDimension
            ? <><input key={value} aria-label={`Dimensions ${axis}`} data-dimension-axis={axis}
              defaultValue={value.replace(' m', '')} disabled={dimensionsLocked} onFocus={event => event.currentTarget.select()}
              onBlur={event => { event.currentTarget.value = event.currentTarget.defaultValue }} onKeyDown={event => {
                if (event.key !== 'Enter' && event.key !== 'Escape') return
                event.preventDefault()
                event.stopPropagation()
                if (event.key === 'Escape' || onSetDimension(axis, event.currentTarget.value)) event.currentTarget.blur()
              }} /><small aria-hidden="true">m</small></> : value}</span>
        })}</dd>
      </div>)}</dl> : <p>Brak zaznaczenia</p>}
    </div>
    <div className="viewport-item-tabs" aria-hidden="true"><span>Item</span><span>Tool</span><span>View</span></div>
  </aside>
}

const shortcuts: Record<string, Action> = {
  Numpad1: 'front', Numpad3: 'right', Numpad7: 'top', Numpad5: 'projection', NumpadDecimal: 'frame',
  Home: 'home', KeyA: 'all', KeyX: 'delete', F2: 'rename', KeyS: 'scale', KeyN: 'item',
  'shift-KeyA': 'add', 'shift-KeyC': 'reset', 'alt-KeyA': 'none', 'ctrl-KeyZ': 'undo', 'ctrl-KeyS': 'save',
  Enter: 'confirm', NumpadEnter: 'confirm', Escape: 'cancel',
}
const clearTransformKeys: Partial<Record<string, TransformProperty>> = { KeyG: 'location', KeyR: 'rotation', KeyS: 'scale' }
const originCommands: Record<OriginCommand, string> = {
  'origin-to-geometry': 'Origin to Geometry', 'geometry-to-origin': 'Geometry to Origin', 'origin-to-cursor': 'Origin to 3D Cursor',
}
const originOptions = Object.entries(originCommands) as [OriginCommand, string][]
type ObjectCommand = OriginCommand | 'duplicate'
const duplicateOption: [ObjectCommand, string] = ['duplicate', 'Duplicate Objects']
const orientations = ['Global', 'Local'] as const
const snapTargets = ['Increment', 'Grid', ...geometrySnapTargets] as const
const snapTargetIcons = { Increment: Grid2X2, Grid: Grid3X3, Vertex: CircleDot, Edge: Minus, Face: Square }
const snapGoals = { 'snap-vertex': 'Vertex', 'snap-edge': 'Edge', 'snap-face': 'Face' } as const

type Menu = 'add' | 'context' | 'context-origin' | 'delete' | 'rename' | 'scale' | 'orientation' | 'object' | 'set-origin' | 'search' | 'snap' | null
type Point = { x: number; y: number }
type MoveModifiers = { ctrlKey?: boolean; shiftKey?: boolean }
type ScaleGuide = { center: Point; pointer: Point }
type VertexMove = {
  vertex: string; axis: MoveAxis | null; anchor: Point | null; input: string; distance: number; offset?: VertexOffset
  baseDistance?: number; baseOffset?: VertexOffset; vertices?: string[]; excludedAxis?: MoveAxis
  constraintOrientation?: TransformOrientation
  copies?: Body[]; fineControl?: boolean; snapped?: boolean; snapHit?: SnapHit
}
type ObjectAdjustment = {
  operation: 'rotate' | 'scale'; axis: MoveAxis | null; exclude: boolean; input: string; constraintOrientation?: TransformOrientation
}
const planeNames: Record<MoveAxis, string> = { X: 'YZ', Y: 'XZ', Z: 'XY' }
const numericKey = /^[0-9.,+-]$|^Backspace$/

function numericInput(input: string, key: string) {
  const next = key === 'Backspace' ? input.slice(0, -1) : input + key
  return /^[+-]?\d*(?:[.,]\d*)?$/.test(next) ? next : input
}

const metersPerUnit = { mm: 0.001, cm: 0.01, dm: 0.1, m: 1, km: 1000 } as const

function parseLength(input: string) {
  const text = input.trim().replace(',', '.')
  const withUnit = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*(mm|cm|dm|m|km)$/i.exec(text)
  if (!withUnit) return Number(text)
  const unit = withUnit[2].toLowerCase() as keyof typeof metersPerUnit
  return Number(withUnit[1]) * metersPerUnit[unit]
}

function adjustmentValue({ input, operation }: ObjectAdjustment) {
  const value = input ? Number(input.replace(',', '.')) : NaN
  return Number.isFinite(value) && (operation === 'rotate' || (value >= 0.01 && value <= 8)) ? value : null
}

function adjustBody(body: Body, view: View, { operation, axis, exclude, constraintOrientation }: ObjectAdjustment, value: number) {
  const local = constraintOrientation === 'Local'
  return operation === 'rotate' ? rotateBody(body, view, axis, value, local) : scaleBody(body, axis, exclude, value, local)
}
function applyMove(body: Body, move: VertexMove, offset: VertexOffset) {
  return (move.vertices ?? [move.vertex]).reduce((next, vertex) => offsetMeshPoint(next, vertex, offset), body)
}
function bodiesWithCopies(bodies: Body[], copies?: Body[]) {
  return copies ? [...bodies.map(body => body.selected ? { ...body, selected: false } : body), ...copies] : bodies
}

function copyName(name: string, used: Set<string>) {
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
function resolveVertexMove(move: VertexMove, body: Body | undefined) {
  const typed = move.input ? Number(move.input.replace(',', '.')) : move.distance
  const valid = !move.axis || Math.abs(typed) <= Number.MAX_SAFE_INTEGER
  const distance = valid ? typed : move.distance
  let offset = move.offset ?? [0, 0, 0] as VertexOffset
  if (move.axis) {
    const [x, y, z] = axisDirection(move.axis, move.constraintOrientation === 'Local' ? body : undefined)
    offset = [x * distance, y * distance, z * distance]
  }
  return { valid, distance, offset }
}
function componentAlong([x, y, z]: VertexOffset, [dx, dy, dz]: VertexOffset) {
  return x * dx + y * dy + z * dz
}
function offsetInPlane(offset: VertexOffset, direction: VertexOffset): VertexOffset {
  const component = componentAlong(offset, direction)
  return [offset[0] - component * direction[0], offset[1] - component * direction[1], offset[2] - component * direction[2]]
}

function snapTranslation(base: VertexOffset, hit: SnapHit, axis: VertexOffset | null, excludedAxis: VertexOffset | null) {
  const desired: VertexOffset = [hit.point[0] - base[0], hit.point[1] - base[1], hit.point[2] - base[2]]
  if (!axis && !excludedAxis) return desired

  function project(offset: VertexOffset): VertexOffset {
    if (excludedAxis) return offsetInPlane(offset, excludedAxis)
    if (!axis) return offset
    const amount = componentAlong(offset, axis)
    return [axis[0] * amount, axis[1] * amount, axis[2] * amount]
  }

  const offset = project(desired)
  if (!hit.surface) {
    if (hit.bodyId === undefined || snapPointContactsHit([base[0] + offset[0], base[1] + offset[1], base[2] + offset[2]], hit)) return offset
    return
  }

  const { normal } = hit.surface
  const correction = componentAlong(desired, normal) - componentAlong(offset, normal)
  const projectedNormal = project(normal)
  const alignment = componentAlong(projectedNormal, normal)
  if (alignment <= 1e-6 && Math.abs(correction) > 1e-8) return
  const scale = alignment > 1e-6 ? correction / alignment : 0
  const translated: VertexOffset = [offset[0] + projectedNormal[0] * scale, offset[1] + projectedNormal[1] * scale, offset[2] + projectedNormal[2] * scale]
  if (snapPointContactsHit([base[0] + translated[0], base[1] + translated[1], base[2] + translated[2]], hit)) return translated
}
function snapDistance(distance: number, step: number, origin = 0) {
  return Math.round((origin + distance) / step) * step - origin
}
function nextConstraintOrientation(sameAxis: boolean, previous: TransformOrientation | undefined, orientation: TransformOrientation) {
  if (!sameAxis) return orientation
  if ((previous ?? 'Global') === orientation) return orientation === 'Global' ? 'Local' : 'Global'
  return undefined
}
const moveAxisKeys: Partial<Record<string, MoveAxis>> = { KeyX: 'X', KeyY: 'Y', KeyZ: 'Z' }
function selectionBounds(start: Point, end: Point) {
  return {
    left: Math.min(start.x, end.x), right: Math.max(start.x, end.x),
    top: Math.min(start.y, end.y), bottom: Math.max(start.y, end.y),
  }
}
const prepared = new Set<SceneGoal>([
  'delete', 'rename', 'scale', 'frame', 'none', 'undo', 'confirm', 'cancel', 'item',
  'enter-edit-mode', 'enter-object-mode', 'edit-mode',
  ...meshSelectionModes.map((mode): SceneGoal => `mesh-${mode}`),
])
const selectionControls = {
  vertex: { label: 'Vertex Select', icon: CircleDot },
  edge: { label: 'Edge Select', icon: Minus },
  face: { label: 'Face Select', icon: Square },
}
function initialBodies(action: SceneGoal): Body[] {
  const cube: Body = { id: 1, shape: 'Cube', name: 'Cube', x: 0, y: 0, scale: 1, selected: true }
  switch (action) {
    case 'scale-to-width': return [scaleBody(cube, 'X', false, 3)]
    case 'set-dimension-y': return [cube]
    case 'set-metric-width': return [scaleBody(cube, 'Z', false, 0.45)]
    case 'snap-increment': return [{ ...cube, x: 0.35 }]
    case 'snap-vertex':
    case 'snap-edge':
    case 'snap-face': return [
      { ...cube, x: -2.2, y: 0.75, height: action === 'snap-face' ? 2.65 : 0.38, scale: 0.38 },
      { ...cube, id: 2, name: 'Target', x: 1.15, selected: false },
    ]
    case 'duplicate-z': return [scaleBody({ ...cube, name: 'Board', height: 0.02 }, 'Z', false, 0.02)]
    case 'clear-location': return [{ ...moveMeshPoint(cube, '1,1,1', 'Z', 0.65), x: 2, y: -1, height: 1.5 }]
    case 'clear-rotation': return [rotateBody({ ...cube, x: -0.7 }, defaultView, 'Z', 35)]
    case 'clear-scale': return [rotateBody(scaleBody({ ...cube, x: 0.7 }, 'X', false, 2.2), defaultView, 'Z', 20)]
    case 'move-local-x':
    case 'scale-local-x': return [rotateBody(scaleBody(cube, 'X', false, 1.8), defaultView, 'Z', 40)]
    case 'origin-to-geometry':
    case 'geometry-to-origin':
    case 'origin-to-cursor': return [scaleBody({ ...cube, x: -0.75 }, 'X', false, 1.45)]
    case 'rotate-at-origin': {
      const door = scaleBody(scaleBody({ ...cube, name: 'Door' }, 'X', false, 2), 'Y', false, 0.16)
      return [moveBodyOrigin(door, [-2, 1, 0])]
    }
  }
  if (precisionTask(action)) {
    return [{ ...cube, x: action === 'precision-move-x' ? 3 : 0 }]
  }
  if (action.startsWith('xray-') || action.startsWith('move-vertex-') || action.startsWith('shortcut-')) {
    return [cube]
  }
  return [
    { id: 1, shape: 'Cube', name: 'Cube', x: action === 'add' ? -2.6 : -0.65, y: 0, scale: action === 'undo' ? 1.45 : 1, selected: prepared.has(action) },
    { id: 2, shape: 'Cone', name: 'Cone', x: 2.45, y: 0.6, height: 0.62, scale: 0.62, selected: action === 'none' },
  ]
}

function freePosition([x, y]: [number, number], bodies: Body[]): [number, number] {
  const clear = (xx: number, yy: number) => bodies.every(body => {
    const clearance = 1.15 + body.scale
    return Math.abs(body.x - xx) >= clearance || Math.abs(body.y - yy) >= clearance
  })
  if (clear(x, y)) return [x, y]
  for (let distance = 2.5; ; distance += 2.5) {
    const nearby: [number, number][] = [[x, y - distance], [x, y + distance], [x + distance, y], [x - distance, y]]
    const position = nearby.find(([xx, yy]) => clear(xx, yy))
    if (position) return position
  }
}

type SceneExerciseProps = {
  draftId: string; goal: SceneGoal; numericScale?: number; done: boolean; onComplete: () => void
}

export function SceneExercise(props: SceneExerciseProps) {
  const [resetCount, setResetCount] = useState(0)
  return <ScenePractice key={resetCount} {...props} restore={resetCount === 0} onReset={() => setResetCount(count => count + 1)} />
}

function ScenePractice({ draftId, goal, numericScale, done, onComplete, restore, onReset }: SceneExerciseProps & {
  restore: boolean; onReset: () => void
}) {
  const isPresent = useIsPresent()
  const precision = precisionTask(goal)
  const metricExercise = goal === 'set-metric-width'
  const directDimensions = goal === 'set-dimension-y' || metricExercise
  const geometrySnapExercise = Object.hasOwn(snapGoals, goal) ? snapGoals[goal as keyof typeof snapGoals] : undefined
  const snapExercise = goal === 'snap-increment' || Boolean(geometrySnapExercise)
  const duplicateExercise = goal === 'duplicate-z'
  const clearProperty = goal.startsWith('clear-') ? goal.slice(6) as TransformProperty : undefined
  const propertyInView = directDimensions || goal === 'scale-to-width' ? 'dimensions'
    : goal === 'precision-move-x' ? 'location' : clearProperty
  const originExercise = Object.hasOwn(originCommands, goal) || goal === 'rotate-at-origin'
  const transformExercise = Boolean(precision || propertyInView || originExercise || snapExercise || duplicateExercise)
  const meshExercise = goal.startsWith('mesh-')
  const xRayExercise = goal.startsWith('xray-')
  const moveExercise = goal.startsWith('move-vertex-')
  const shortcutExercise = goal.startsWith('shortcut-')
  const grabExercise = goal.startsWith('shortcut-grab')
  const boxExercise = goal === 'xray-visible' || goal === 'xray-all'
  const restored = useExerciseDraft(draftId, () => {
    const pendingScale = goal === 'confirm' || goal === 'cancel'
    return {
      bodies: initialBodies(goal), view: goal === 'precision-move-x' ? { ...defaultView, x: 4 }
        : goal === 'rotate-at-origin' || goal === 'move-local-x' || goal === 'scale-local-x' ? { ...defaultView, elevation: 0.66 }
        : geometrySnapExercise ? { ...defaultView, elevation: 0.58 }
        : duplicateExercise ? { ...defaultView, y: 0.3, distance: 7 }
        : moveExercise || shortcutExercise ? { ...defaultView, y: 1, distance: 8.5 }
        : xRayExercise ? { ...defaultView, y: 1, distance: 6.7 }
        : goal === 'home' ? { ...defaultView, x: -3, distance: 5 } : defaultView,
      cursor: (goal === 'reset' || goal === 'origin-to-cursor' ? [2, 1] : [0, 0]) as [number, number],
      orientation: 'Global' as TransformOrientation,
      snapEnabled: false, absoluteSnap: false, snapTarget: 'Increment' as SnapTarget,
      item: false, editMode: meshExercise || boxExercise || moveExercise || goal === 'enter-object-mode' ||
        (shortcutExercise && goal !== 'shortcut-tab'),
      xRay: false, selectedVertices: [] as string[], vertexMove: null as VertexMove | null,
      adjustment: null as ObjectAdjustment | null,
      selectionMode: (goal === 'mesh-vertex' || goal === 'shortcut-select-vertex' ? 'edge' : 'vertex') as MeshSelectionMode,
      menu: (pendingScale ? 'scale' : null) as Menu, input: '',
      mouseScale: pendingScale ? 1.4 : 1,
      meshOpen: false, menuAnchor: null as Point | null, status: '',
      history: goal === 'undo' ? [initialBodies('scale')] : [], nextId: 3,
    }
  }, restore)
  const [bodies, setBodies] = useState(restored.bodies)
  const [view, setView] = useState(restored.view)
  const [cursor, setCursor] = useState(restored.cursor)
  const [orientation, setOrientation] = useState(restored.orientation ?? 'Global')
  const [snapEnabled, setSnapEnabled] = useState(restored.snapEnabled ?? false)
  const [absoluteSnap, setAbsoluteSnap] = useState(restored.absoluteSnap ?? false)
  const [snapTarget, setSnapTarget] = useState(restored.snapTarget ?? 'Increment')
  const [item, setItem] = useState(restored.item)
  const [editMode, setEditMode] = useState(restored.editMode ?? meshExercise)
  const [xRay, setXRay] = useState(restored.xRay ?? false)
  const [selectedVertices, setSelectedVertices] = useState(restored.selectedVertices ?? [])
  const [vertexMove, setVertexMove] = useState<VertexMove | null>(() => restored.vertexMove ? {
    ...restored.vertexMove, anchor: null, baseDistance: restored.vertexMove.distance, baseOffset: restored.vertexMove.offset,
  } : null)
  const currentMove = useRef(vertexMove)
  const [adjustment, setAdjustment] = useState(restored.adjustment ?? null)
  const currentAdjustment = useRef(adjustment)
  const [box, setBox] = useState<ReturnType<typeof selectionBounds> | null>(null)
  const [boxSelectArmed, setBoxSelectArmed] = useState(false)
  const [selectionMode, setSelectionMode] = useState(restored.selectionMode ?? 'vertex')
  const [menu, setMenu] = useState(restored.menu)
  const canSetOrigin = originExercise && !editMode
  const canDuplicate = duplicateExercise && !editMode
  const contextMenuOpen = menu === 'context' || menu === 'context-origin'
  const objectMenuOpen = menu === 'object' || menu === 'set-origin'
  const originSubmenuOpen = menu === 'set-origin' || menu === 'context-origin'
  const [input, setInput] = useState(restored.input)
  const [mouseScale, setMouseScale] = useState(restored.mouseScale)
  const [guide, setGuide] = useState<ScaleGuide | null>(null)
  const [meshOpen, setMeshOpen] = useState(restored.meshOpen)
  const [menuAnchor, setMenuAnchor] = useState(restored.menuAnchor)
  const [status, setStatus] = useState(restored.status)
  const history = useRef(restored.history)
  const nextId = useRef(restored.nextId)
  const sceneRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const popupRef = useRef<HTMLDivElement>(null)
  const snapMenuRef = useRef<HTMLButtonElement>(null)
  const pointer = useRef<Point | null>(null)
  const scaleStart = useRef<{ center: Point; distance: number; base: number } | null>(null)
  const graded = useRef(false)
  const drag = useRef<{ x: number; y: number; distance: number; mode: 'orbit' | 'pan'; pointerId: number } | null>(null)
  const suppressPick = useRef(false)
  const boxStart = useRef<{ point: Point; pointerId: number; usedShortcut: boolean } | null>(null)
  const wheelGesture = useRef<{ time: number; start: number } | null>(null)
  const sceneBodies = bodiesWithCopies(bodies, vertexMove?.copies)
  const selected = sceneBodies.find(body => body.selected)
  const movePreview = vertexMove ? resolveVertexMove(vertexMove, selected) : null
  const adjustmentPreview = adjustment && adjustmentValue(adjustment)
  const scalePreview = menu === 'scale' ? (input ? Number(input.replace(',', '.')) : mouseScale) : 0
  let rendered = sceneBodies
  if (vertexMove && movePreview?.offset.some(value => Math.abs(value) > 0.000001)) {
    rendered = sceneBodies.map(body => body.selected && (!editMode || body.id === selected?.id) ? applyMove(body, vertexMove, movePreview.offset) : body)
  } else if (adjustment && adjustmentPreview !== null) {
    rendered = bodies.map(body => body.selected ? adjustBody(body, view, adjustment, adjustmentPreview) : body)
  } else if (scalePreview > 0 && scalePreview <= 8) {
    rendered = bodies.map(body => !body.selected ? body : editMode
      ? body.id === selected?.id ? scaleMeshVertices(body, selectedVertices, scalePreview) : body
      : { ...body, scale: body.scale * scalePreview })
  }
  const renderedSelection = rendered.find(body => body.id === selected?.id)

  useLayoutEffect(() => {
    const scene = sceneRef.current
    if (isPresent && scene && !scene.contains(document.activeElement)) scene.focus({ preventScroll: true })
  }, [isPresent])

  useSaveExerciseDraft(draftId, {
    bodies, view, cursor, orientation, snapEnabled, absoluteSnap, snapTarget, item, editMode, xRay, selectedVertices, vertexMove, adjustment, selectionMode,
    menu, input, mouseScale, meshOpen, menuAnchor, status,
    history: history.current, nextId: nextId.current,
  })

  useLayoutEffect(() => {
    const popup = popupRef.current
    const stage = stageRef.current
    if (!popup || !stage || !menuAnchor) return
    function place() {
      if (!popup || !stage || !menuAnchor) return
      popup.style.left = `${Math.max(5, Math.min(menuAnchor.x, stage.clientWidth - popup.offsetWidth - 5))}px`
      popup.style.top = `${Math.max(5, Math.min(menuAnchor.y, stage.clientHeight - popup.offsetHeight - 5))}px`
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(stage)
    observer.observe(popup)
    return () => observer.disconnect()
  }, [menu, menuAnchor])

  useLayoutEffect(() => {
    if (menu === 'rename' || menu === 'search') popupRef.current?.querySelector('input')?.select()
  }, [menu])

  function mark(action: SceneGoal) {
    if (!isPresent || done || graded.current || action !== goal) return
    graded.current = true
    wheelGesture.current = null
    setStatus('')
    onComplete()
  }

  function updateVertexMove(move: VertexMove | null) {
    currentMove.current = move
    setVertexMove(move)
  }

  function updateAdjustment(next: ObjectAdjustment | null) {
    currentAdjustment.current = next
    setAdjustment(next)
  }

  function gradePrecision(operation: 'move' | ObjectAdjustment['operation'], axis: MoveAxis | null, exclude: boolean,
    value: number | null, constraintOrientation: TransformOrientation = 'Global') {
    if (!precision || done || editMode || selected?.id !== 1) return
    if (operation === precision.operation && axis === precision.axis && exclude === precision.exclude && value === precision.value &&
      (!precision.constraintOrientation || constraintOrientation === precision.constraintOrientation) &&
      (!precision.headerOrientation || orientation === precision.headerOrientation)) {
      mark(goal)
    } else setStatus('Transformacja zatwierdzona. Sprawdź operację, osie i wartość podane w zadaniu.')
  }

  function cancelBoxSelection() {
    boxStart.current = null
    setBox(null)
    setBoxSelectArmed(false)
  }

  function toggleEditMode(viaShortcut = false) {
    if (menu) return
    if (!selected && !editMode) {
      setStatus('Najpierw zaznacz obiekt siatkowy.')
      return
    }
    updateVertexMove(null)
    updateAdjustment(null)
    cancelBoxSelection()
    setEditMode(!editMode)
    if (editMode) mark(goal === 'edit-mode' ? goal : 'enter-object-mode')
    else {
      setStatus('')
      mark(xRay && goal === 'xray-enable' ? 'xray-enable' : 'enter-edit-mode')
      if (viaShortcut) mark('shortcut-tab')
    }
  }

  function toggleXRay(viaShortcut = false) {
    setXRay(!xRay)
    if (!xRay && editMode) {
      mark('xray-enable')
      if (viaShortcut) mark('shortcut-xray')
    }
  }

  function selectMeshMode(mode: MeshSelectionMode, viaShortcut = false) {
    if (!editMode) return
    setSelectionMode(mode)
    mark(`mesh-${mode}`)
    if (viaShortcut) mark(`shortcut-select-${mode}`)
  }

  function confirmVertexMove() {
    const move = currentMove.current
    if (!move) return
    const start = bodiesWithCopies(bodies, move.copies)
    const active = start.find(body => body.selected)
    if (!active) return
    const { valid, distance, offset } = resolveVertexMove(move, active)
    if (!valid) {
      setStatus('Podaj poprawną odległość przesunięcia.')
      return
    }
    const { axis, vertex } = move
    updateVertexMove(null)
    if (!move.copies && !offset.some(value => Math.abs(value) > 0.000001)) return
    const movedBody = applyMove(active, move, offset)
    const next = start.map(body => body.id === active.id ? movedBody : !editMode && body.selected ? applyMove(body, move, offset) : body)
    change(next)
    const stage = stageRef.current
    if (stage?.clientWidth && stage.clientHeight) {
      const { clientWidth: width, clientHeight: height } = stage
      const point = vertex ? meshScreenVertices(movedBody, view, width, height).find(point => point.id === vertex)
        : bodyScreenPosition(movedBody, view, width, height)
      if (!point || point.x < 0 || point.x > width || point.y < 0 || point.y > height) {
        setView(previous => frameBodies(previous, next, width / height))
      }
    }
    if (!editMode) {
      if (goal === 'snap-increment' && active.id === 1 && move.snapped && !move.input && snapTarget === 'Increment' && !absoluteSnap && axis === 'X' &&
        Math.abs(distance - viewportGridSpacing(view)) < 1e-8) mark('snap-increment')
      if (geometrySnapExercise && active.id === 1 && move.snapHit?.bodyId === 2 && !move.input && snapTarget === geometrySnapExercise) {
        mark(goal)
      }
      if (duplicateExercise && movedBody.sourceId === 1 && next.length === 2 && move.input && axis === 'Z') {
        const original = next.find(body => body.id === 1)
        if (original && Math.abs(bodyHeight(movedBody) - bodyHeight(original) - 0.6) < 1e-8 &&
          movedBody.x === original.x && movedBody.y === original.y) mark('duplicate-z')
      }
      gradePrecision('move', move.excludedAxis ?? axis, Boolean(move.excludedAxis), move.input ? distance : null, move.constraintOrientation)
      return
    }
    if (done) return
    if (grabExercise) {
      mark(axis ? `shortcut-grab-${axis}` : 'shortcut-grab')
      return
    }
    if (!moveExercise || (move.vertices?.length ?? 1) !== 1) return
    if (!axis) {
      setStatus('Swobodne przesunięcie zatwierdzone. Aby zaliczyć zadanie, użyj osi wskazanej w poleceniu.')
      return
    }
    const action = `move-vertex-${axis}` as const
    if (goal === action) mark(action)
    else if (goal === 'move-vertex-X-2' && axis === 'X' && Math.abs(Math.abs(distance) - 2) < 1e-9) mark(goal)
    else setStatus('Przesunięcie zatwierdzone. Sprawdź oś i odległość podane w zadaniu.')
  }

  function cancelVertexMove() {
    const copies = currentMove.current?.copies
    if (copies) change(bodiesWithCopies(bodies, copies))
    updateVertexMove(null)
    setStatus('')
  }

  function startDuplicate() {
    if (!canDuplicate || !selected || currentMove.current || currentAdjustment.current) return
    const used = new Set(bodies.map(body => body.name))
    const copies = bodies.filter(body => body.selected).map(body => ({
      ...structuredClone(body), id: nextId.current++, name: copyName(body.name, used), sourceId: body.id,
    }))
    closeMenu()
    setStatus('')
    updateVertexMove({ vertex: '', axis: null, anchor: pointer.current, input: '', distance: 0, copies })
  }

  function handleVertexMoveKey(event: globalThis.KeyboardEvent) {
    const move = currentMove.current
    if (event.code === 'KeyG' && !move) {
      if (menu) return false
      if (event.repeat) return true
      const vertices = editMode && selected ? selectedVertices.filter(vertex => meshVertexIds(selected).includes(vertex)) : []
      const vertex = editMode ? vertices[0] : ''
      if (selected && vertex !== undefined) {
        cancelBoxSelection()
        setStatus('')
        updateVertexMove({ vertex, vertices: editMode ? vertices : undefined, axis: null, anchor: pointer.current, input: '', distance: 0 })
      } else setStatus(editMode ? 'Zaznacz element siatki, który chcesz przesunąć.' : 'Najpierw zaznacz obiekt.')
      return true
    }
    if (!move) return false
    const axis = moveAxisKeys[event.code]
    if (axis) {
      if (event.repeat) return true
      setStatus('')
      const { offset } = resolveVertexMove(move, selected)
      const exclude = Boolean(event.shiftKey)
      const sameAxis = axis === (exclude ? move.excludedAxis : move.axis)
      const constraintOrientation = transformExercise && !editMode
        ? nextConstraintOrientation(sameAxis, move.constraintOrientation, orientation) : sameAxis ? undefined : 'Global'
      const direction = axisDirection(axis, constraintOrientation === 'Local' ? selected : undefined)
      if (exclude || !constraintOrientation) {
        const excludedAxis = exclude && constraintOrientation ? axis : undefined
        const baseOffset = excludedAxis ? offsetInPlane(offset, direction) : offset
        updateVertexMove({ ...move, axis: null, anchor: pointer.current,
          input: '', distance: 0, baseOffset, offset: baseOffset, excludedAxis, constraintOrientation })
      } else {
        const distance = componentAlong(offset, direction)
        updateVertexMove({ ...move, axis, anchor: pointer.current,
          baseDistance: distance, distance, constraintOrientation, excludedAxis: undefined })
      }
    } else if (event.code === 'Escape') {
      cancelVertexMove()
    } else if (event.code === 'Enter' || event.code === 'NumpadEnter') {
      if (!event.repeat) confirmVertexMove()
    } else if (move.axis && numericKey.test(event.key)) {
      const input = numericInput(move.input, event.key)
      if (input !== move.input) {
        const { distance } = resolveVertexMove(move, selected)
        updateVertexMove({ ...move, input, distance, baseDistance: distance, anchor: pointer.current })
      }
    } else return false
    return true
  }

  function handleObjectAdjustmentKey(event: globalThis.KeyboardEvent) {
    const active = currentAdjustment.current
    if (!active) {
      const operation = event.code === 'KeyR' ? 'rotate' : event.code === 'KeyS' ? 'scale' : null
      if (!operation || menu || currentMove.current) return false
      if (!event.repeat) {
        setStatus(selected ? '' : 'Najpierw zaznacz obiekt.')
        if (selected) updateAdjustment({ operation, axis: null, exclude: false, input: '' })
      }
      return true
    }
    const axis = moveAxisKeys[event.code]
    if (axis) {
      if (event.repeat || (event.shiftKey && active.operation === 'rotate')) return true
      const exclude = Boolean(event.shiftKey)
      const constraintOrientation = nextConstraintOrientation(active.axis === axis && active.exclude === exclude,
        active.constraintOrientation, orientation)
      updateAdjustment({ ...active, axis: constraintOrientation ? axis : null, exclude, constraintOrientation })
    } else if (event.code === 'Escape') {
      updateAdjustment(null)
      setStatus('')
    } else if (event.code === 'Enter' || event.code === 'NumpadEnter') {
      if (!event.repeat) confirmObjectAdjustment(active)
    } else if (numericKey.test(event.key)) {
      setStatus('')
      updateAdjustment({ ...active, input: numericInput(active.input, event.key) })
    }
    return true
  }

  function confirmObjectAdjustment(active: ObjectAdjustment) {
    const value = adjustmentValue(active)
    if (value === null) {
      setStatus(active.operation === 'rotate' ? 'Wpisz kąt obrotu.' : 'Wpisz mnożnik skali od 0,01 do 8.')
      return
    }
    updateAdjustment(null)
    let updated = selected
    if (active.operation === 'rotate' ? value % 360 !== 0 : value !== 1) {
      const next = bodies.map(body => body.selected ? adjustBody(body, view, active, value) : body)
      updated = next.find(body => body.id === selected?.id)
      change(next)
    }
    if (goal === 'scale-to-width' && !done && updated?.id === 1) {
      const [x, y, z] = bodyDimensions(updated)
      if (active.operation === 'scale' && active.axis === 'X' && !active.exclude &&
        Math.abs(x - 9) < 1e-8 && Math.abs(y - 2) < 1e-8 && Math.abs(z - 2) < 1e-8) mark(goal)
      else setStatus('Sprawdź odczyt Dimensions X i użyj skalowania wzdłuż X. Zmianę możesz cofnąć przez Ctrl + Z.')
    }
    gradePrecision(active.operation, active.axis, active.exclude, value, active.constraintOrientation)
  }

  function setDimension(axis: MoveAxis, input: string) {
    if (!isPresent || !selected || editMode || menu || currentMove.current || currentAdjustment.current) return false
    const value = parseLength(input)
    const current = bodyDimensions(selected)[axes.indexOf(axis)]
    if (current <= 0 || !Number.isFinite(value / current) || value <= 0) {
      setStatus('Wpisz dodatni wymiar dla osi, na której siatka ma rozmiar.')
      return false
    }
    if (value !== current) change(bodies.map(body => body.id === selected.id ? scaleBodyDimension(body, axis, value / current) : body))
    setStatus('')
    sceneRef.current?.focus({ preventScroll: true })
    if (selected.id === 1 && axis === 'Y' && value === 3.5) mark('set-dimension-y')
    if (selected.id === 1 && axis === 'X' && Math.abs(value - 0.4) < 1e-8) mark('set-metric-width')
    return true
  }

  function clearTransform(property: TransformProperty) {
    if (!selected) {
      setStatus('Najpierw zaznacz obiekt.')
      return
    }
    change(bodies.map(body => body.selected ? clearBodyTransform(body, property) : body))
    setStatus('')
    if (selected.id === 1) mark(`clear-${property}`)
  }

  function applyOriginCommand(command: OriginCommand) {
    if (editMode || !selected) return
    const next = bodies.map(body => body.selected ? changeBodyOrigin(body, command, cursor) : body)
    if (next.some((body, index) => body !== bodies[index])) {
      change(next)
      if (selected.id === 1) mark(command)
    }
    closeMenu()
  }

  function applyObjectCommand(command: ObjectCommand) {
    if (command === 'duplicate') startDuplicate()
    else applyOriginCommand(command)
  }

  function refreshMovePreview(modifiers: MoveModifiers, enabled = snapEnabled) {
    const stage = stageRef.current
    if (currentMove.current && pointer.current && stage) {
      updateMovePreview(pointer.current, stage.clientWidth, stage.clientHeight, modifiers, enabled)
    }
  }

  function toggleSnap(modifiers: MoveModifiers = {}) {
    const enabled = !snapEnabled
    setSnapEnabled(enabled)
    refreshMovePreview(modifiers, enabled)
  }

  useLayoutEffect(() => {
    if (!isPresent) return
    function handleViewportShortcut(event: globalThis.KeyboardEvent) {
      if (event.target instanceof HTMLInputElement && (menu === 'search' || event.target.hasAttribute('data-dimension-axis'))) return
      if ((currentMove.current || currentAdjustment.current) && event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey && event.code === 'KeyZ') {
        event.preventDefault()
        event.stopPropagation()
        if (!event.repeat) {
          updateVertexMove(null)
          updateAdjustment(null)
          setStatus('')
        }
        return
      }
      if (event.altKey && !event.ctrlKey && !event.shiftKey && !event.metaKey && event.code === 'KeyZ') {
        event.preventDefault()
        event.stopPropagation()
        if (!event.repeat) toggleXRay(true)
        return
      }
      if (snapExercise && event.shiftKey && !event.altKey && !event.metaKey && event.code === 'Tab') {
        event.preventDefault()
        event.stopPropagation()
        if (event.repeat) return
        if (event.ctrlKey) toggleHeaderMenu('snap', snapMenuRef.current ?? undefined)
        else toggleSnap(event)
        return
      }
      if (canDuplicate && event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey && event.code === 'KeyD') {
        event.preventDefault()
        event.stopPropagation()
        if (!event.repeat) startDuplicate()
        return
      }
      if (snapExercise && (event.key === 'Control' || event.key === 'Shift')) refreshMovePreview(event)
      if (snapExercise && currentMove.current && (event.code === 'Enter' || event.code === 'NumpadEnter') &&
        (event.ctrlKey || event.shiftKey) && !event.altKey && !event.metaKey) {
        event.preventDefault()
        event.stopPropagation()
        if (!event.repeat) confirmVertexMove()
        return
      }
      const transformObjectMode = transformExercise && !editMode
      const shiftConstraint = transformObjectMode && moveAxisKeys[event.code] && (currentAdjustment.current || currentMove.current)
      if ((event.shiftKey && event.key !== '+' && !shiftConstraint) || event.ctrlKey || event.altKey || event.metaKey) return
      if ((transformObjectMode && handleObjectAdjustmentKey(event)) || handleVertexMoveKey(event)) {
        event.preventDefault()
        event.stopPropagation()
        return
      }
      if ((event.code === 'KeyB' && editMode && selected && !menu && !currentMove.current && !boxStart.current) ||
        (event.code === 'Escape' && (boxSelectArmed || boxStart.current))) {
        event.preventDefault()
        event.stopPropagation()
        if (!event.repeat) {
          if (event.code === 'Escape') cancelBoxSelection()
          else setBoxSelectArmed(true)
        }
        return
      }
      const modeIndex = editMode && !menu
        ? meshSelectionModes.findIndex((_, index) => event.code === `Digit${index + 1}`)
        : -1
      if (event.key !== 'Tab' && modeIndex === -1) return
      event.preventDefault()
      event.stopPropagation()
      if (event.repeat) return
      if (modeIndex === -1) toggleEditMode(true)
      else selectMeshMode(meshSelectionModes[modeIndex], true)
    }
    window.addEventListener('keydown', handleViewportShortcut, true)
    function releaseModifier(event: globalThis.KeyboardEvent) {
      if (event.key === 'Control' || event.key === 'Shift') refreshMovePreview(event)
    }
    if (snapExercise) window.addEventListener('keyup', releaseModifier)
    function moveOutsideStage(event: globalThis.PointerEvent) {
      const stage = stageRef.current
      if (!currentMove.current || !event.isPrimary || event.pointerType !== 'mouse' ||
        !stage || !(event.target instanceof Node) || stage.contains(event.target)) return
      const rect = stage.getBoundingClientRect()
      updateMovePreview({ x: event.clientX - rect.left, y: event.clientY - rect.top }, rect.width, rect.height, event)
    }
    window.addEventListener('pointermove', moveOutsideStage)
    return () => {
      window.removeEventListener('keydown', handleViewportShortcut, true)
      if (snapExercise) window.removeEventListener('keyup', releaseModifier)
      window.removeEventListener('pointermove', moveOutsideStage)
    }
  })

  function change(next: Body[]) {
    history.current.push(bodies)
    setBodies(next)
  }

  function useMenu(next: Menu, anchor?: Point) {
    const stage = stageRef.current
    const canvas = stage?.querySelector('canvas')
    const location = anchor ?? pointer.current ?? { x: (canvas?.clientWidth ?? 0) / 2, y: (canvas?.clientHeight ?? 0) / 2 }
    setStatus('')
    setMenu(next)
    setMenuAnchor(location)
    setMeshOpen(false)
    setInput(next === 'rename' ? selected?.name ?? '' : '')
    if (next === 'scale') setMouseScale(1)
    if (next === 'scale' && selected && canvas && pointer.current) {
      const center = bodyScreenPosition(selected, view, canvas.clientWidth, canvas.clientHeight)
      const distance = Math.hypot(location.x - center.x, location.y - center.y)
      scaleStart.current = { center, distance, base: 1 }
      setGuide({ center, pointer: location })
    }
  }

  function toggleHeaderMenu(next: 'object' | 'orientation' | 'snap', button?: HTMLButtonElement) {
    if (currentMove.current || currentAdjustment.current) return
    if (menu === next || (next === 'object' && objectMenuOpen)) {
      closeMenu()
      return
    }
    const stage = stageRef.current
    const x = stage && button ? button.getBoundingClientRect().left - stage.getBoundingClientRect().left : 5
    useMenu(next, { x, y: 5 })
  }

  function closeMenu() {
    setMenu(null)
    setGuide(null)
    scaleStart.current = null
    sceneRef.current?.focus({ preventScroll: true })
  }

  function apply(shape?: Shape) {
    if (menu === 'add' && shape) {
      if (editMode && selected) {
        const next = addMeshPrimitive(selected, shape, cursor)
        const existing = new Set(meshVertexIds(selected))
        change(bodies.map(body => body.id === selected.id ? next : body))
        setSelectedVertices(meshVertexIds(next).filter(vertex => !existing.has(vertex)))
      } else {
        const [x, y] = freePosition(cursor, bodies)
        change([...bodies.map(body => ({ ...body, selected: false })), {
          id: nextId.current++, shape, name: shape, x, y, height: 0, scale: 1, selected: true,
        }])
      }
    } else if (menu === 'delete' && selected) {
      if (editMode) {
        change(bodies.map(body => body.id === selected.id ? deleteMeshElements(body, selectedVertices, selectionMode) : body))
      } else change(bodies.filter(body => !body.selected))
      setSelectedVertices([])
    } else if (menu === 'rename' && selected) {
      if (!input.trim() || input.trim() === selected.name) {
        setStatus('Wpisz inną nazwę obiektu.')
        return
      }
      change(bodies.map(body => body.id === selected.id ? { ...body, name: input.trim() } : body))
      if (selected.id === 1) mark('rename')
    } else if (menu === 'scale' && selected) {
      if (!(scalePreview > 0 && scalePreview <= 8 && scalePreview !== 1)) {
        setStatus('Wpisz mnożnik większy od 0 i nie większy niż 8, różny od 1.')
        return
      }
      change(rendered)
    } else return
    if (menu !== 'rename' && !editMode && (menu !== 'scale' || numericScale === undefined || (input && scalePreview === numericScale))) mark(menu)
    closeMenu()
    return true
  }

  function perform(action: Action) {
    setStatus('')
    switch (action) {
      case 'orbit': setView(previous => ({ ...previous, azimuth: previous.azimuth + 0.45 })); break
      case 'pan': setView(previous => ({ ...previous, x: previous.x + 0.7 })); break
      case 'zoom': setView(previous => ({ ...previous, distance: previous.distance > 4 ? previous.distance * 0.77 : 8 })); break
      case 'front': setView(previous => ({ ...previous, azimuth: 0, elevation: 0, ortho: true })); break
      case 'right': setView(previous => ({ ...previous, azimuth: Math.PI / 2, elevation: 0, ortho: true })); break
      case 'top': setView(previous => ({ ...previous, azimuth: 0, elevation: Math.PI / 2 - 0.001, ortho: true })); break
      case 'projection': setView(previous => ({ ...previous, ortho: !previous.ortho })); break
      case 'frame':
      case 'home':
      case 'reset': {
        const framed = action === 'frame' ? bodies.filter(body => body.selected) : bodies
        if (action === 'frame' && !framed.length) return
        const stage = stageRef.current
        const aspect = stage?.clientWidth && stage.clientHeight ? stage.clientWidth / stage.clientHeight : 16 / 9
        wheelGesture.current = null
        setView(previous => frameBodies(previous, framed, aspect))
        if (action === 'reset') setCursor([0, 0])
        break
      }
      case 'select':
        if (!bodies.length) return
        setBodies(bodies.map((body, index) => ({ ...body, selected: index === 0 })))
        break
      case 'all':
      case 'none':
        if (editMode) {
          setSelectedVertices(action === 'all' && selected ? meshVertexIds(selected) : [])
          return
        }
        setBodies(bodies.map(body => ({ ...body, selected: action === 'all' })))
        break
      case 'add':
        useMenu('add')
        return
      case 'delete':
      case 'rename':
      case 'scale':
        if (!selected) { setStatus('Najpierw zaznacz obiekt.'); return }
        if (editMode && action !== 'rename' && !selectedVertices.length) { setStatus('Najpierw zaznacz elementy siatki.'); return }
        useMenu(action)
        return
      case 'context': useMenu('context'); break
      case 'item':
        setItem(!item)
        if (item) return
        break
      case 'undo': {
        const previous = history.current.pop()
        if (!previous) { setStatus('Brak operacji do cofnięcia.'); return }
        setBodies(previous)
        const active = previous.find(body => body.selected)
        const vertices = new Set(active ? meshVertexIds(active) : [])
        setSelectedVertices(selectedVertices.filter(vertex => vertices.has(vertex)))
        break
      }
      case 'save': setStatus('Zapis projektu zasymulowany.'); break
      case 'confirm': {
        if (menu === 'search') {
          const first = matchingCommands[0]
          if (first) applyObjectCommand(first[0])
          return
        }
        if (!menu || menu === 'add' || contextMenuOpen) return
        const confirmsScale = menu === 'scale'
        if (!apply()) return
        if (goal === 'confirm' && (!confirmsScale || editMode)) return
        break
      }
      case 'cancel': {
        if (!menu) return
        const cancelsScale = menu === 'scale'
        closeMenu()
        if (goal === 'cancel' && (!cancelsScale || editMode)) return
        break
      }
    }
    mark(action)
  }

  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!isPresent || currentMove.current || currentAdjustment.current) return
    if (event.repeat || event.metaKey) return
    if (menu === 'scale' && !event.ctrlKey && !event.altKey && /^[0-9.,]$|^Backspace$/.test(event.key)) {
      event.preventDefault()
      event.stopPropagation()
      setInput(previous => {
        const next = event.key === 'Backspace' ? previous.slice(0, -1) : previous + event.key
        return /^\d*(?:[.,]\d*)?$/.test(next) ? next : previous
      })
      return
    }
    const editing = event.target instanceof HTMLInputElement
    const enter = event.code === 'Enter' || event.code === 'NumpadEnter'
    if (editing && !enter && event.code !== 'Escape') return
    if (event.target instanceof HTMLButtonElement && enter) return
    if ((canSetOrigin || canDuplicate) && event.code === 'F3' && !event.altKey && !event.ctrlKey && !event.shiftKey) {
      event.preventDefault()
      event.stopPropagation()
      useMenu('search')
      return
    }
    const propertyToClear = transformExercise && !editMode && !menu && event.altKey && !event.ctrlKey && !event.shiftKey
      ? clearTransformKeys[event.code] : undefined
    if (propertyToClear) {
      event.preventDefault()
      event.stopPropagation()
      clearTransform(propertyToClear)
      return
    }
    const key = `${event.ctrlKey ? 'ctrl-' : ''}${event.altKey ? 'alt-' : ''}${event.shiftKey ? 'shift-' : ''}${event.code}`
    const action = shortcuts[key]
    if (!action) return
    if (menu && action !== 'confirm' && action !== 'cancel') {
      if (contextMenuOpen || menu === 'add') closeMenu()
      event.preventDefault()
      event.stopPropagation()
      return
    }
    if ((action === 'confirm' || action === 'cancel') && !menu) return
    event.preventDefault()
    event.stopPropagation()
    perform(action)
  }

  function pointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (!isPresent || !event.isPrimary || drag.current || boxStart.current) return
    suppressPick.current = false
    sceneRef.current?.focus({ preventScroll: true })
    if (currentAdjustment.current) {
      if (event.button === 0) {
        event.preventDefault()
        suppressPick.current = true
        confirmObjectAdjustment(currentAdjustment.current)
      }
      return
    }
    if (currentMove.current && event.button === 0) {
      event.preventDefault()
      suppressPick.current = true
      const rect = event.currentTarget.getBoundingClientRect()
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top }
      updateMovePreview(point, rect.width, rect.height, event)
      confirmVertexMove()
      return
    }
    if (currentMove.current || menu) return
    if (editMode && selected && event.button === 0) {
      event.preventDefault()
      const rect = event.currentTarget.getBoundingClientRect()
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top }
      pointer.current = point
      boxStart.current = { point, pointerId: event.pointerId, usedShortcut: boxSelectArmed }
      setBox(selectionBounds(point, point))
      event.currentTarget.setPointerCapture(event.pointerId)
      return
    }
    if (event.button !== 1 && event.pointerType !== 'touch') return
    event.preventDefault()
    drag.current = { x: event.clientX, y: event.clientY, distance: 0, mode: event.shiftKey ? 'pan' : 'orbit', pointerId: event.pointerId }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function updateMovePreview(location: Point, width: number, height: number, modifiers?: MoveModifiers, enabled = snapEnabled) {
    const previous = pointer.current
    pointer.current = location
    const move = currentMove.current
    if (!move || move.input || !selected || width <= 0 || height <= 0) return
    const { axis, vertex } = move
    const fineControl = snapExercise && Boolean(modifiers?.shiftKey)
    const rebase = fineControl !== Boolean(move.fineControl)
    const anchor = rebase ? previous ?? move.anchor : move.anchor
    const snapped = snapExercise && enabled !== Boolean(modifiers?.ctrlKey)
    if (!anchor) {
      updateVertexMove({ ...move, anchor: location, fineControl, snapped })
      return
    }
    const speed = fineControl ? 0.1 : 1
    const dx = (location.x - anchor.x) * speed, dy = (location.y - anchor.y) * speed
    const local = move.constraintOrientation === 'Local'
    const baseOffset = (rebase ? move.offset : move.baseOffset) ?? [0, 0, 0] as VertexOffset
    const baseDistance = rebase ? move.distance : move.baseDistance ?? 0
    const snapHit = snapped && snapTarget !== 'Increment' ? snapPointAtPointer(sceneBodies.filter(body => !body.selected),
      snapTarget, view, width, height, location.x, location.y) : undefined
    if (snapHit) {
      const localBody = local ? selected : undefined
      const direction = axis ? axisDirection(axis, localBody) : null
      const excludedDirection = move.excludedAxis ? axisDirection(move.excludedAxis, localBody) : null
      const bases = snapTarget === 'Grid' || vertex ? [meshPointPosition(selected, vertex)]
        : (snapHit.contactNormals?.length ? snapHit.contactNormals : [snapHit.surface?.normal])
          .map(normal => closestMeshPoint(selected, snapHit.point, normal))
      const offset = bases.map(base => snapTranslation(base, snapHit, direction, excludedDirection))
        .reduce<VertexOffset | undefined>((best, offset) =>
          offset && (!best || componentAlong(offset, offset) < componentAlong(best, best) - 1e-8) ? offset : best, undefined)
      if (offset) {
        const distance = direction ? componentAlong(offset, direction) : 0
        updateVertexMove({ ...move, anchor, baseOffset, baseDistance, distance, offset, fineControl, snapped: true, snapHit })
        return
      }
    }
    const incrementSnap = snapped && snapTarget === 'Increment'
    const step = incrementSnap ? viewportGridSpacing(view) * speed : 0
    const origin: VertexOffset = incrementSnap && absoluteSnap ? meshPointPosition(selected, vertex) : [0, 0, 0]
    if (!axis) {
      const shifted = offsetMeshPoint(selected, vertex, baseOffset)
      const [x, y, z] = meshPointViewOffset(shifted, vertex, view, width, height, dx, dy, move.excludedAxis, local)
      let offset: VertexOffset = [baseOffset[0] + x, baseOffset[1] + y, baseOffset[2] + z]
      if (incrementSnap) {
        const snappedOffset: VertexOffset = [0, 0, 0]
        for (const candidate of axes) {
          if (candidate === move.excludedAxis) continue
          const direction = axisDirection(candidate, local ? selected : undefined)
          const amount = snapDistance(componentAlong(offset, direction), step, componentAlong(origin, direction))
          snappedOffset[0] += amount * direction[0]
          snappedOffset[1] += amount * direction[1]
          snappedOffset[2] += amount * direction[2]
        }
        offset = snappedOffset
      }
      updateVertexMove({ ...move, anchor, baseOffset, offset, fineControl, snapped: incrementSnap, snapHit: undefined })
      return
    }
    const shifted = moveMeshPoint(selected, vertex, axis, baseDistance, local)
    const distance = baseDistance + meshPointAxisDistance(shifted, vertex, axis, view, width, height, dx, dy, local)
    const target = incrementSnap ? snapDistance(distance, step, componentAlong(origin, axisDirection(axis, local ? selected : undefined)))
      : dx || dy ? Math.round(distance * (fineControl ? 1000 : 100)) / (fineControl ? 1000 : 100) : baseDistance
    updateVertexMove({ ...move, anchor, baseDistance, distance: target, fineControl, snapped: incrementSnap, snapHit: undefined })
  }

  function pointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!isPresent || !event.isPrimary) return
    const rect = event.currentTarget.getBoundingClientRect()
    const location = { x: event.clientX - rect.left, y: event.clientY - rect.top }
    if (currentMove.current) {
      updateMovePreview(location, rect.width, rect.height, event)
      return
    }
    pointer.current = location
    if (boxStart.current?.pointerId === event.pointerId) {
      setBox(selectionBounds(boxStart.current.point, location))
      return
    }
    if (menu === 'scale' && selected) {
      const start = scaleStart.current
      if (!start) {
        const center = bodyScreenPosition(selected, view, rect.width, rect.height)
        const distance = Math.hypot(location.x - center.x, location.y - center.y)
        scaleStart.current = { center, distance, base: mouseScale }
        setGuide({ center, pointer: location })
        return
      }
      setGuide({ center: start.center, pointer: location })
      if (!input) {
        const distance = Math.hypot(location.x - start.center.x, location.y - start.center.y)
        const multiplier = start.distance >= 24
          ? distance / start.distance
          : 1 + (distance - start.distance) / 90
        setMouseScale(Math.max(0.05, Math.min(8, start.base * multiplier)))
      }
      return
    }
    const state = drag.current
    if (!state || state.pointerId !== event.pointerId) return
    const dx = event.clientX - state.x, dy = event.clientY - state.y
    if (!dx && !dy) return
    state.x = event.clientX
    state.y = event.clientY
    state.distance += Math.hypot(dx, dy)
    setView(previous => state.mode === 'orbit' ? {
      ...previous, azimuth: previous.azimuth - dx * 0.012, elevation: Math.max(-1.48, Math.min(1.48, previous.elevation + dy * 0.012)),
    } : panView(previous, dx, dy, rect.height))
  }

  function pointerUp(event: PointerEvent<HTMLCanvasElement>) {
    const released = isPresent && event.type === 'pointerup'
    const start = boxStart.current
    if (start?.pointerId === event.pointerId) {
      cancelBoxSelection()
      if (!editMode || !released || !selected) return
      const rect = event.currentTarget.getBoundingClientRect()
      const end = { x: event.clientX - rect.left, y: event.clientY - rect.top }
      if (Math.hypot(end.x - start.point.x, end.y - start.point.y) < 4) {
        if (start.usedShortcut) return
        const picked = pickMeshElement(selected, view, rect.width, rect.height, end.x, end.y, selectionMode, xRay)
        setSelectedVertices(event.shiftKey ? [...new Set([...selectedVertices, ...picked])] : picked)
        setStatus('')
        if (selectionMode === 'vertex' && event.shiftKey && selectedVertices.length &&
          picked.some(vertex => !selectedVertices.includes(vertex))) {
          mark('shortcut-extend-selection')
        }
        return
      }
      const bounds = selectionBounds(start.point, end)
      const vertices = meshScreenVertices(selected, view, rect.width, rect.height)
      const picks = vertices.filter(vertex => (xRay || vertex.visible) && vertex.x >= bounds.left && vertex.x <= bounds.right &&
        vertex.y >= bounds.top && vertex.y <= bounds.bottom)
      const ids = picks.map(vertex => vertex.id)
      const result = event.shiftKey ? [...new Set([...selectedVertices, ...ids])] : ids
      setSelectedVertices(result)
      if (start.usedShortcut && ids.length) mark('shortcut-box-select')
      if (done || !boxExercise || selectionMode !== 'vertex' || selected.id !== 1 || selected.shape !== 'Cube') return
      setStatus(`Zaznaczone wierzchołki: ${result.length}/${vertices.length}.`)
      const required = vertices.filter(vertex => xRay || vertex.visible)
      if (required.length && required.length === result.length && required.every(vertex => result.includes(vertex.id))) {
        if (xRay && required.length === 8) mark('xray-all')
        if (!xRay && required.length < vertices.length) mark('xray-visible')
      }
      return
    }
    const state = drag.current
    if (!state || state.pointerId !== event.pointerId) return
    drag.current = null
    if (state.distance > 7) {
      suppressPick.current = true
      if (released) mark(state.mode)
    }
  }

  const constrainedAxis = vertexMove?.excludedAxis ?? vertexMove?.axis ?? adjustment?.axis
  const excludedAxis = Boolean(vertexMove?.excludedAxis || adjustment?.exclude)
  const localConstraint = (vertexMove?.constraintOrientation ?? adjustment?.constraintOrientation) === 'Local'
  const axisDescription = localConstraint ? 'lokalna oś' : 'globalna oś'
  const planeDescription = localConstraint ? 'lokalna płaszczyzna' : 'płaszczyzna'
  const adjustmentLabel = adjustment?.operation === 'rotate' ? 'Obrót' : 'Skala'
  const SnapTargetIcon = snapTargetIcons[snapTarget]
  const adjustmentConstraint = adjustment?.axis
    ? ` · ${adjustment.exclude ? `${planeDescription} ${planeNames[adjustment.axis]}` : `${axisDescription} ${adjustment.axis}`}`
    : adjustment?.operation === 'rotate' ? ' · oś widoku' : ''
  const objectCommands = canDuplicate ? [duplicateOption] : originOptions
  const matchingCommands = menu === 'search'
    ? objectCommands.filter(([, title]) => title.toLowerCase().includes(input.trim().toLowerCase())) : objectCommands

  return <div ref={sceneRef} className="practice-scene" tabIndex={0} aria-label="Obszar treningowy 3D"
    onPointerEnter={event => {
      if (isPresent && event.pointerType === 'mouse' && !(document.activeElement instanceof HTMLInputElement)) sceneRef.current?.focus({ preventScroll: true })
    }} onKeyDown={keyDown}>
    <div className="practice-bar">
      <button className="viewport-mode" type="button" aria-keyshortcuts="Tab" onClick={() => toggleEditMode()}>
        <Box size={14} aria-hidden="true" /> {editMode ? 'Edit Mode' : 'Object Mode'} <ChevronDown size={12} aria-hidden="true" />
      </button>
      {(canSetOrigin || canDuplicate) && <button className="viewport-header-menu" type="button"
        aria-expanded={objectMenuOpen} onClick={event => toggleHeaderMenu('object', event?.currentTarget)}>Object</button>}
      {transformExercise && !editMode && <button className="viewport-mode viewport-header-menu" type="button"
        aria-label={`Transform Orientation: ${orientation}`} title="Transform Orientation"
        aria-expanded={menu === 'orientation'} onClick={event => toggleHeaderMenu('orientation', event?.currentTarget)}>
        {orientation} <ChevronDown size={12} aria-hidden="true" />
      </button>}
      {snapExercise && <div className="viewport-snap-controls">
        <button className="viewport-header-menu" type="button" aria-label="Snap" aria-pressed={snapEnabled}
          aria-keyshortcuts="Shift+Tab" title="Snap (Shift + Tab)" onClick={toggleSnap}>
          <Magnet size={15} aria-hidden="true" />
        </button>
        <button ref={snapMenuRef} className="viewport-header-menu" type="button" aria-label="Snapping"
          aria-expanded={menu === 'snap'} aria-keyshortcuts="Control+Shift+Tab" title={`Snapping — ${snapTarget}`}
          onClick={event => toggleHeaderMenu('snap', event?.currentTarget)}>
          <SnapTargetIcon size={13} aria-hidden="true" /><ChevronDown size={11} aria-hidden="true" />
        </button>
      </div>}
      {editMode && <div className="viewport-selection-modes" role="group" aria-label="Tryb zaznaczania siatki">
        {meshSelectionModes.map((mode, index) => {
          const { label, icon: Icon } = selectionControls[mode]
          return <button key={mode} type="button" aria-label={label} aria-pressed={selectionMode === mode}
            aria-keyshortcuts={String(index + 1)} title={`${label} (${index + 1})`} onClick={() => selectMeshMode(mode)}>
            <Icon size={15} aria-hidden="true" />
          </button>
        })}
      </div>}
      <div className="viewport-view-controls">
        <Layers className="viewport-overlay-icon" size={14} aria-hidden="true" />
        <button type="button" aria-label="X-Ray" aria-pressed={xRay} aria-keyshortcuts="Alt+Z" title="X-Ray (Alt + Z)" onClick={() => toggleXRay()}>
          <SquaresIntersect size={16} aria-hidden="true" />
        </button>
        <span className="viewport-shading" aria-hidden="true"><span><Circle size={13} /><CircleDot size={13} className="viewport-shading-active" /><Circle size={13} fill="currentColor" /></span><ChevronDown size={11} /></span>
      </div>
      <button className="viewport-reset" type="button" onClick={onReset} aria-label="Przywróć scenę" title="Przywróć scenę"><RotateCcw size={14} aria-hidden="true" /></button>
    </div>
    <div className="practice-stage" ref={stageRef}>
      <SceneDrawing bodies={rendered} view={view} grid cursor={cursor} editMode={editMode}
        selectionMode={selectionMode}
        vertexState={{ xRay, selected: selectedVertices, bodyId: selected?.id }}
        snapPoint={vertexMove?.input ? undefined : vertexMove?.snapHit?.point}
        axisGuide={selected && constrainedAxis
          ? { axis: constrainedAxis, origin: meshPointPosition(selected, vertexMove?.vertex ?? ''),
            ...(excludedAxis ? { exclude: true } : {}), ...(localConstraint ? { localBody: selected } : {}) }
          : undefined}
        label={geometrySnapExercise ? 'Scena z dwiema kostkami do ćwiczenia przyciągania'
          : duplicateExercise ? 'Scena z płytą' : goal === 'rotate-at-origin' ? 'Scena z drzwiami i punktem Origin przy zawiasie'
          : transformExercise || xRayExercise || moveExercise ? 'Scena z kostką'
          : editMode ? 'Scena z siatką zaznaczonej bryły' : 'Scena z kostką i stożkiem'}
        className={editMode ? 'practice-canvas practice-canvas-box' : 'practice-canvas'}
        onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp}
        onWheel={event => {
          if (!isPresent || !event.deltaY) return
          event.preventDefault()
          if (menu || currentMove.current || currentAdjustment.current) return
          const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 160 : 1
          const delta = Math.max(-180, Math.min(180, event.deltaY * unit))
          const distance = Math.max(2.5, Math.min(Math.max(40, view.distance), view.distance * Math.exp(delta * 0.002)))
          if (distance === view.distance) return
          setView({ ...view, distance })

          const time = performance.now()
          const previous = wheelGesture.current
          const start = previous && time - previous.time < 450 ? previous.start : view.distance
          wheelGesture.current = { time, start }
          if (Math.abs(Math.log(distance / start)) >= 0.16) mark('zoom')
        }}
        onContextMenu={event => {
          event.preventDefault()
          if (currentMove.current) {
            cancelVertexMove()
            return
          }
          if (currentAdjustment.current) {
            updateAdjustment(null)
            setStatus('')
            return
          }
          if (boxSelectArmed || boxStart.current) {
            cancelBoxSelection()
            return
          }
          if (!menu) perform('context')
          else closeMenu()
        }}
        onPick={id => {
          if (!isPresent || suppressPick.current || currentAdjustment.current) return
          if (menu === 'scale') {
            if (goal === 'confirm' && !done) setStatus('W tym ćwiczeniu zatwierdź klawiszem.')
            else apply()
            return
          }
          if (menu) { closeMenu(); return }
          if (editMode || (goal === 'none' && !done && id === null)) return
          setBodies(bodies.map(body => ({ ...body, selected: body.id === id })))
          setSelectedVertices([])
          if (id !== null) mark('select')
        }} />
      {box && <div className="viewport-selection-box" aria-hidden="true" style={{
        left: box.left, top: box.top, width: box.right - box.left, height: box.bottom - box.top,
      }} />}
      {menu === 'scale' ? <ScaleReadout input={input} factor={scalePreview} /> : <div className="viewport-caption">
        <span>{viewLabel(view)}</span>
        {selected && <span className="viewport-active-object">Collection <ChevronRight size={10} aria-hidden="true" /> {selected.name}</span>}
      </div>}
      {boxSelectArmed && <div className="viewport-move-readout" role="status">Box Select · przeciągnij ramkę</div>}
      {vertexMove && movePreview && <div className="viewport-move-readout" aria-label="Podgląd przesunięcia">
        {vertexMove.snapHit && !vertexMove.input ? <span>Snap · {snapTarget}</span> : vertexMove.axis ? <span>
          Przesunięcie {vertexMove.input || movePreview.distance.toFixed(4)} · {axisDescription} {vertexMove.axis}
        </span> : <span>{vertexMove.excludedAxis ? `Przesunięcie · ${planeDescription} ${planeNames[vertexMove.excludedAxis]}` : 'Swobodne przesunięcie'}</span>}
      </div>}
      {adjustment && <div className="viewport-move-readout" aria-label={`Podgląd transformacji: ${adjustmentLabel.toLowerCase()}`}>
        <span>{adjustmentLabel}{adjustmentConstraint} · {adjustment.input ? `${adjustment.input}${adjustment.operation === 'rotate' ? '°' : ''}` : 'wpisz wartość'}</span>
      </div>}
      <div className="viewport-tools" aria-hidden="true">
        <span><MousePointer2 size={16} /></span><span><Crosshair size={16} /></span><span><Move size={16} /></span>
        <span><Rotate3D size={16} /></span><span><Scaling size={16} /></span><span><SquareDashed size={16} /></span>
      </div>
      {!item && <ViewAxes view={view} />}
      {item && <ItemPanel selected={renderedSelection} propertyInView={propertyInView} onSetDimension={directDimensions ? setDimension : undefined}
        dimensionsLocked={editMode || Boolean(menu || vertexMove || adjustment)} />}
      {menu === 'scale' && guide && <div className="viewport-scale-guide" aria-hidden="true" style={{
        left: guide.center.x, top: guide.center.y,
        width: Math.hypot(guide.pointer.x - guide.center.x, guide.pointer.y - guide.center.y),
        rotate: `${Math.atan2(guide.pointer.y - guide.center.y, guide.pointer.x - guide.center.x)}rad`,
      }} />}
      {menu && menu !== 'scale' && <div className={menu === 'snap' ? 'viewport-popup viewport-snap-popup' : 'viewport-popup'} ref={popupRef}>
        {menu === 'add' ? <>
          <div className="viewport-popup-panel">
            <strong>Add</strong>
            <button type="button" className={meshOpen ? 'viewport-popup-active' : undefined} aria-expanded={meshOpen}
              onPointerEnter={() => setMeshOpen(true)} onClick={() => setMeshOpen(true)}>
              <Box size={14} aria-hidden="true" /> Mesh <ChevronRight size={13} aria-hidden="true" />
            </button>
            {['Curve', 'Surface', 'Text', 'Empty', 'Light', 'Camera'].map(label =>
              <button type="button" key={label} disabled>{label}</button>)}
          </div>
          {meshOpen && <div className="viewport-popup-panel">
            <strong>Mesh</strong>
            {shapes.map(shape => <button type="button" key={shape} onClick={() => apply(shape)}>
              <Box size={14} aria-hidden="true" />{shape}
            </button>)}
          </div>}
        </> : menu === 'orientation' ? <div className="viewport-popup-panel">
          <strong>Transform Orientation</strong>
          {orientations.map(value => <button key={value} type="button" className={value === orientation ? 'viewport-popup-active' : undefined}
            aria-pressed={value === orientation} onClick={() => { setOrientation(value); closeMenu() }}>{value}</button>)}
        </div> : menu === 'snap' ? <div className="viewport-popup-panel viewport-snap-settings">
          <strong>Snap Target</strong>
          {snapTargets.map(target => {
            const Icon = snapTargetIcons[target]
            return <button key={target} type="button" aria-pressed={snapTarget === target}
              className={snapTarget === target ? 'viewport-popup-active' : undefined}
              onClick={() => { setSnapTarget(target); closeMenu() }}><Icon size={14} aria-hidden="true" />{target}</button>
          })}
          {snapTarget === 'Increment' && <label><input type="checkbox" checked={absoluteSnap}
            onChange={event => setAbsoluteSnap(event.target.checked)} /> Absolute Increment Snap</label>}
        </div> : objectMenuOpen || contextMenuOpen ? <>
          <div className="viewport-popup-panel">
            <strong>{objectMenuOpen ? 'Object' : 'Menu kontekstowe'}</strong>
            {canSetOrigin && <button type="button" disabled={!selected} aria-expanded={originSubmenuOpen}
              onClick={() => setMenu(objectMenuOpen ? 'set-origin' : 'context-origin')}>Set Origin <ChevronRight size={13} aria-hidden="true" /></button>}
            {canDuplicate && <button type="button" disabled={!selected} onClick={startDuplicate}>Duplicate Objects <kbd>Shift + D</kbd></button>}
            {contextMenuOpen && <>
              <button type="button" disabled={!selected} onClick={() => useMenu('rename')}>Rename <kbd>F2</kbd></button>
              <button type="button" disabled={!selected} onClick={() => useMenu('delete')}>Delete <kbd>X</kbd></button>
            </>}
          </div>
          {originSubmenuOpen && <div className="viewport-popup-panel">
            <strong>Set Origin</strong>
            {originOptions.map(([command, title]) => <button key={command} type="button" onClick={() => applyOriginCommand(command)}>{title}</button>)}
          </div>}
        </> : menu === 'search' ? <div className="viewport-popup-panel viewport-search">
          <input aria-label="Wyszukaj polecenie" placeholder="Search" value={input} onChange={event => setInput(event.target.value)} autoFocus />
          {matchingCommands.map(([command, title]) => <button key={command} type="button" disabled={!selected}
            onClick={() => applyObjectCommand(command)}>{title}</button>)}
          {!matchingCommands.length && <span className="viewport-search-empty">Brak poleceń</span>}
        </div> : menu === 'delete' ? <div className="viewport-popup-panel viewport-delete">
          <strong>Delete</strong>
          <button type="button" onClick={() => apply()}>Delete <kbd>Enter</kbd></button>
        </div> : <div className="viewport-popup-panel viewport-rename">
          <label>Object Name<input aria-label="Nazwa obiektu" value={input} onChange={event => setInput(event.target.value)} autoFocus /></label>
        </div>}
      </div>}
    </div>
    {status && <p className="practice-status" role="status">{status}</p>}
  </div>
}
