import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useIsPresent } from 'motion/react'
import { Box, ChevronDown, ChevronRight, Circle, CircleDot, Crosshair, Layers, Minus, Move, MousePointer2, Rotate3D, RotateCcw, Scaling, Square, SquareDashed, SquaresIntersect } from 'lucide-react'
import {
  bodyDimensions, bodyHeight, bodyScreenPosition, meshScreenVertices, meshPointAxisDistance, meshPointViewOffset,
  addMeshPrimitive, defaultView, deleteMeshElements, frameBodies, meshPointPosition, meshVertexIds, moveMeshPoint, offsetAlongAxis,
  offsetMeshPoint, panView, pickMeshElement, scaleMeshVertices, SceneDrawing, shapes,
  type Body, type Shape, type VertexOffset, type View,
} from './scene-drawing'
import { meshSelectionModes, type Action, type MeshSelectionMode, type MoveAxis, type SceneGoal } from './questions'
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

function ItemPanel({ selected }: { selected?: Body }) {
  const transforms = selected ? [
    { label: 'Location', values: [selected.x, -selected.y, bodyHeight(selected)].map(value => `${value.toFixed(2)} m`) },
    { label: 'Rotation', values: ['0°', '0°', '0°'] },
    { label: 'Scale', values: Array<string>(3).fill(selected.scale.toFixed(2)) },
    { label: 'Dimensions', values: bodyDimensions(selected).map(value => `${value} m`) },
  ] : []
  return <aside className="practice-item" aria-label="Panel Item">
    <div className="viewport-item-content">
      <strong><ChevronDown size={12} aria-hidden="true" /> Transform</strong>
      {selected ? <dl>{transforms.map(({ label, values }) => <div key={label}>
        <dt>{label}</dt>
        <dd>{values.map((value, index) => <span key={index}><b>{'XYZ'[index]}</b>{value}</span>)}</dd>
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

type Menu = 'add' | 'context' | 'delete' | 'rename' | 'scale' | null
type Point = { x: number; y: number }
type ScaleGuide = { center: Point; pointer: Point }
type VertexMove = {
  vertex: string; axis: MoveAxis | null; anchor: Point | null; input: string; distance: number; offset?: VertexOffset
  baseDistance?: number; baseOffset?: VertexOffset; vertices?: string[]
}
function applyMove(body: Body, move: VertexMove, offset: VertexOffset) {
  return (move.vertices ?? [move.vertex]).reduce((next, vertex) => offsetMeshPoint(next, vertex, offset), body)
}
function resolveVertexMove(move: VertexMove) {
  const typed = move.input ? Number(move.input.replace(',', '.')) : move.distance
  const valid = !move.axis || Math.abs(typed) <= Number.MAX_SAFE_INTEGER
  const distance = valid ? typed : move.distance
  const offset: VertexOffset = move.axis ? offsetAlongAxis(move.axis, distance) : move.offset ?? [0, 0, 0]
  return { valid, distance, offset }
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
  if (action.startsWith('xray-') || action.startsWith('move-vertex-') || action.startsWith('shortcut-')) {
    return [{ id: 1, shape: 'Cube', name: 'Cube', x: 0, y: 0, scale: 1, selected: true }]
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
  const meshExercise = goal.startsWith('mesh-')
  const xRayExercise = goal.startsWith('xray-')
  const moveExercise = goal.startsWith('move-vertex-')
  const shortcutExercise = goal.startsWith('shortcut-')
  const grabExercise = goal.startsWith('shortcut-grab')
  const boxExercise = goal === 'xray-visible' || goal === 'xray-all'
  const restored = useExerciseDraft(draftId, () => {
    const pendingScale = goal === 'confirm' || goal === 'cancel'
    return {
      bodies: initialBodies(goal), view: moveExercise || shortcutExercise ? { ...defaultView, y: 1, distance: 8.5 }
        : xRayExercise ? { ...defaultView, y: 1, distance: 6.7 }
        : goal === 'home' ? { ...defaultView, x: -3, distance: 5 } : defaultView,
      cursor: (goal === 'reset' ? [2, 1] : [0, 0]) as [number, number],
      item: false, editMode: meshExercise || boxExercise || moveExercise || goal === 'enter-object-mode' ||
        (shortcutExercise && goal !== 'shortcut-tab'),
      xRay: false, selectedVertices: [] as string[], vertexMove: null as VertexMove | null,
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
  const [item, setItem] = useState(restored.item)
  const [editMode, setEditMode] = useState(restored.editMode ?? meshExercise)
  const [xRay, setXRay] = useState(restored.xRay ?? false)
  const [selectedVertices, setSelectedVertices] = useState(restored.selectedVertices ?? [])
  const [vertexMove, setVertexMove] = useState<VertexMove | null>(() => restored.vertexMove ? {
    ...restored.vertexMove, anchor: null, baseDistance: restored.vertexMove.distance, baseOffset: restored.vertexMove.offset,
  } : null)
  const currentMove = useRef(vertexMove)
  const [box, setBox] = useState<ReturnType<typeof selectionBounds> | null>(null)
  const [boxSelectArmed, setBoxSelectArmed] = useState(false)
  const [selectionMode, setSelectionMode] = useState(restored.selectionMode ?? 'vertex')
  const [menu, setMenu] = useState(restored.menu)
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
  const pointer = useRef<Point | null>(null)
  const scaleStart = useRef<{ center: Point; distance: number; base: number } | null>(null)
  const graded = useRef(false)
  const drag = useRef<{ x: number; y: number; distance: number; mode: 'orbit' | 'pan'; pointerId: number } | null>(null)
  const suppressPick = useRef(false)
  const boxStart = useRef<{ point: Point; pointerId: number; usedShortcut: boolean } | null>(null)
  const wheelGesture = useRef<{ time: number; start: number } | null>(null)
  const selected = bodies.find(body => body.selected)
  const movePreview = vertexMove ? resolveVertexMove(vertexMove) : null
  const scalePreview = menu === 'scale' ? (input ? Number(input.replace(',', '.')) : mouseScale) : 0
  let rendered = bodies
  if (vertexMove && movePreview?.offset.some(value => Math.abs(value) > 0.000001)) {
    rendered = bodies.map(body => body.selected && (!editMode || body.id === selected?.id) ? applyMove(body, vertexMove, movePreview.offset) : body)
  } else if (scalePreview > 0 && scalePreview <= 8) {
    rendered = bodies.map(body => !body.selected ? body : editMode
      ? body.id === selected?.id ? scaleMeshVertices(body, selectedVertices, scalePreview) : body
      : { ...body, scale: body.scale * scalePreview })
  }

  useLayoutEffect(() => {
    const scene = sceneRef.current
    if (isPresent && scene && !scene.contains(document.activeElement)) scene.focus({ preventScroll: true })
  }, [isPresent])

  useSaveExerciseDraft(draftId, {
    bodies, view, cursor, item, editMode, xRay, selectedVertices, vertexMove, selectionMode,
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
    if (menu === 'rename') popupRef.current?.querySelector('input')?.select()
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
    if (!move || !selected) return
    const { valid, distance, offset } = resolveVertexMove(move)
    if (!valid) {
      setStatus('Podaj poprawną odległość przesunięcia.')
      return
    }
    const { axis, vertex } = move
    updateVertexMove(null)
    if (!offset.some(value => Math.abs(value) > 0.000001)) return
    const movedBody = applyMove(selected, move, offset)
    const next = bodies.map(body => body.id === selected.id ? movedBody : !editMode && body.selected ? applyMove(body, move, offset) : body)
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
    if (done || !editMode) return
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
      const { offset } = resolveVertexMove(move)
      if (move.axis === axis) {
        updateVertexMove({ vertex: move.vertex, vertices: move.vertices, axis: null, anchor: pointer.current, input: '', distance: 0, baseOffset: offset, offset })
      } else {
        const [x, y, z] = offset
        const distance = axis === 'X' ? x : axis === 'Y' ? -z : y
        updateVertexMove({ vertex: move.vertex, vertices: move.vertices, axis, anchor: pointer.current, input: move.input, baseDistance: distance, distance })
      }
    } else if (event.code === 'Escape') {
      updateVertexMove(null)
      setStatus('')
    } else if (event.code === 'Enter' || event.code === 'NumpadEnter') {
      if (!event.repeat) confirmVertexMove()
    } else if (move.axis && (event.key === 'Backspace' || /^[0-9.,+-]$/.test(event.key))) {
      const input = event.key === 'Backspace' ? move.input.slice(0, -1) : move.input + event.key
      if (/^[+-]?\d*(?:[.,]\d*)?$/.test(input)) {
        const { distance } = resolveVertexMove(move)
        updateVertexMove({ ...move, input, distance, baseDistance: distance, anchor: pointer.current })
      }
    } else return false
    return true
  }

  useLayoutEffect(() => {
    if (!isPresent) return
    function handleViewportShortcut(event: globalThis.KeyboardEvent) {
      if (currentMove.current && event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey && event.code === 'KeyZ') {
        event.preventDefault()
        event.stopPropagation()
        if (!event.repeat) {
          if (currentMove.current) {
            updateVertexMove(null)
            setStatus('')
          } else perform('undo')
        }
        return
      }
      if (event.altKey && !event.ctrlKey && !event.shiftKey && !event.metaKey && event.code === 'KeyZ') {
        event.preventDefault()
        event.stopPropagation()
        if (!event.repeat) toggleXRay(true)
        return
      }
      if ((event.shiftKey && event.key !== '+') || event.ctrlKey || event.altKey || event.metaKey) return
      if (handleVertexMoveKey(event)) {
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
    function moveOutsideStage(event: globalThis.PointerEvent) {
      const stage = stageRef.current
      if (!currentMove.current || !event.isPrimary || event.pointerType !== 'mouse' ||
        !stage || !(event.target instanceof Node) || stage.contains(event.target)) return
      const rect = stage.getBoundingClientRect()
      updateMovePreview({ x: event.clientX - rect.left, y: event.clientY - rect.top }, rect.width, rect.height)
    }
    window.addEventListener('pointermove', moveOutsideStage)
    return () => {
      window.removeEventListener('keydown', handleViewportShortcut, true)
      window.removeEventListener('pointermove', moveOutsideStage)
    }
  })

  function change(next: Body[]) {
    history.current.push(bodies)
    setBodies(next)
  }

  function useMenu(next: Menu) {
    const stage = stageRef.current
    const canvas = stage?.querySelector('canvas')
    const location = pointer.current ?? { x: (canvas?.clientWidth ?? 0) / 2, y: (canvas?.clientHeight ?? 0) / 2 }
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
        if (!menu || menu === 'add' || menu === 'context') return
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
    if (!isPresent || currentMove.current) return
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
    const key = `${event.ctrlKey ? 'ctrl-' : ''}${event.altKey ? 'alt-' : ''}${event.shiftKey ? 'shift-' : ''}${event.code}`
    const action = shortcuts[key]
    if (!action) return
    if (menu && action !== 'confirm' && action !== 'cancel') {
      if (menu === 'context' || menu === 'add') closeMenu()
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
    if (currentMove.current && event.button === 0) {
      event.preventDefault()
      const rect = event.currentTarget.getBoundingClientRect()
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top }
      updateMovePreview(point, rect.width, rect.height)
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

  function updateMovePreview(location: Point, width: number, height: number) {
    pointer.current = location
    const move = currentMove.current
    if (!move || move.input || !selected || width <= 0 || height <= 0) return
    const { axis, anchor, vertex } = move
    if (!anchor) {
      updateVertexMove({ ...move, anchor: location })
      return
    }
    const dx = location.x - anchor.x, dy = location.y - anchor.y
    if (!axis) {
      const base = move.baseOffset ?? [0, 0, 0]
      const shifted = offsetMeshPoint(selected, vertex, base)
      const [x, y, z] = meshPointViewOffset(shifted, vertex, view, width, height, dx, dy)
      updateVertexMove({ ...move, offset: [base[0] + x, base[1] + y, base[2] + z] })
      return
    }
    const base = move.baseDistance ?? 0
    const shifted = moveMeshPoint(selected, vertex, axis, base)
    const distance = meshPointAxisDistance(shifted, vertex, axis, view, width, height, dx, dy)
    updateVertexMove({ ...move, distance: dx || dy ? Math.round((base + distance) * 100) / 100 : base })
  }

  function pointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!isPresent || !event.isPrimary) return
    const rect = event.currentTarget.getBoundingClientRect()
    const location = { x: event.clientX - rect.left, y: event.clientY - rect.top }
    pointer.current = location
    if (currentMove.current) {
      updateMovePreview(location, rect.width, rect.height)
      return
    }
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

  return <div ref={sceneRef} className="practice-scene" tabIndex={0} aria-label="Obszar treningowy 3D"
    onPointerEnter={event => {
      if (isPresent && event.pointerType === 'mouse' && !(document.activeElement instanceof HTMLInputElement)) sceneRef.current?.focus({ preventScroll: true })
    }} onKeyDown={keyDown}>
    <div className="practice-bar">
      <button className="viewport-mode" type="button" aria-keyshortcuts="Tab" onClick={() => toggleEditMode()}>
        <Box size={14} aria-hidden="true" /> {editMode ? 'Edit Mode' : 'Object Mode'} <ChevronDown size={12} aria-hidden="true" />
      </button>
      {editMode && <div className="viewport-selection-modes" role="group" aria-label="Tryb zaznaczania siatki">
        {meshSelectionModes.map((mode, index) => {
          const { label, icon: Icon } = selectionControls[mode]
          return <button key={mode} type="button" aria-label={label} aria-pressed={selectionMode === mode}
            aria-keyshortcuts={String(index + 1)} title={`${label} (${index + 1})`} onClick={() => selectMeshMode(mode)}>
            <Icon size={15} aria-hidden="true" />
          </button>
        })}
      </div>}
      <div className="viewport-selection-modes">
        <button type="button" aria-label="X-Ray" aria-pressed={xRay} aria-keyshortcuts="Alt+Z" title="X-Ray (Alt + Z)" onClick={() => toggleXRay()}>
          <SquaresIntersect size={16} aria-hidden="true" />
        </button>
      </div>
      <span className="viewport-shading" aria-hidden="true"><Layers size={14} /><span><Circle size={13} /><CircleDot size={13} className="viewport-shading-active" /><Circle size={13} fill="currentColor" /></span><ChevronDown size={11} /></span>
      <button className="viewport-reset" type="button" onClick={onReset} aria-label="Przywróć scenę" title="Przywróć scenę"><RotateCcw size={14} aria-hidden="true" /></button>
    </div>
    <div className="practice-stage" ref={stageRef}>
      <SceneDrawing bodies={rendered} view={view} grid cursor={cursor} editMode={editMode}
        selectionMode={selectionMode}
        vertexState={{ xRay, selected: selectedVertices, bodyId: selected?.id }}
        axisGuide={selected && vertexMove?.axis
          ? { axis: vertexMove.axis, origin: meshPointPosition(selected, vertexMove.vertex) } : undefined}
        label={xRayExercise || moveExercise ? 'Scena z kostką' : editMode ? 'Scena z siatką zaznaczonej bryły' : 'Scena z kostką i stożkiem'}
        className={editMode ? 'practice-canvas practice-canvas-box' : 'practice-canvas'}
        onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp}
        onWheel={event => {
          if (!isPresent || !event.deltaY) return
          event.preventDefault()
          if (menu || currentMove.current) return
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
            updateVertexMove(null)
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
          if (!isPresent || suppressPick.current) return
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
        {vertexMove.axis ? <span>
          Przesunięcie {vertexMove.input || movePreview.distance.toFixed(4)} · globalna oś {vertexMove.axis}
        </span> : <span>Swobodne przesunięcie</span>}
      </div>}
      <div className="viewport-tools" aria-hidden="true">
        <span><MousePointer2 size={16} /></span><span><Crosshair size={16} /></span><span><Move size={16} /></span>
        <span><Rotate3D size={16} /></span><span><Scaling size={16} /></span><span><SquareDashed size={16} /></span>
      </div>
      {!item && <ViewAxes view={view} />}
      {item && <ItemPanel selected={selected} />}
      {menu === 'scale' && guide && <div className="viewport-scale-guide" aria-hidden="true" style={{
        left: guide.center.x, top: guide.center.y,
        width: Math.hypot(guide.pointer.x - guide.center.x, guide.pointer.y - guide.center.y),
        rotate: `${Math.atan2(guide.pointer.y - guide.center.y, guide.pointer.x - guide.center.x)}rad`,
      }} />}
      {menu && menu !== 'scale' && <div className="viewport-popup" ref={popupRef}>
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
        </> : menu === 'context' ? <div className="viewport-popup-panel">
          <strong>Menu kontekstowe</strong>
          <button type="button" disabled={!selected} onClick={() => useMenu('rename')}>Rename <kbd>F2</kbd></button>
          <button type="button" disabled={!selected} onClick={() => useMenu('delete')}>Delete <kbd>X</kbd></button>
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
