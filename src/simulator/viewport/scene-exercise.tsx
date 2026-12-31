import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useIsPresent } from 'motion/react'
import { Box, ChevronDown, ChevronRight, Circle, CircleDot, CircleDotDashed, Crosshair, Grid2X2, Grid3X3, Layers, Magnet, Minus, Move, Rotate3D, RotateCcw, Scaling, Square, SquareDashed, SquaresIntersect } from 'lucide-react'
import { geometrySnapTargets, meshSelectionModes, moveAxes, pivotOptions, type MeshSelectionMode, type MoveAxis, type OriginCommand, type PivotPoint, type SnapTarget, type TransformOrientation, type TransformProperty } from '../scene/types'
import type { Action, SceneGoal } from '../exercises/goals'
import { bodyHeight, cursorWorld, meshPointPosition, meshVertexIds, type Body, type CursorPosition, type VertexOffset } from '../scene/model'
import { bodyScreenPosition, frameBodies, framePoints, orbitView, panView, setViewpoint, viewportGridSpacing, worldScreenPosition, zoomView, type Viewpoint } from '../scene/camera'
import { objectsInBox, selectionBounds } from '../scene/box-selection'
import { meshScreenVertices, pickMeshElement } from '../scene/mesh-selection'
import { shapes, type Shape } from '../scene/meshes'
import { SceneDrawing } from '../scene/scene-drawing'
import { SimulatorWorkspace } from '../workspace/editor-layout'
import { Outliner } from '../workspace/outliner'
import { addMeshPrimitive, deleteMeshElements, setMeshSelectionPosition } from '../commands/mesh'
import { bodiesWithCopies, duplicateSelectedObjects, nextObjectName } from '../commands/duplicate'
import { cursorAtPointer } from '../commands/cursor'
import { changeBodyOrigin } from '../commands/origin'
import { transformPivot } from '../commands/pivot'
import { previewMove } from '../commands/move-preview'
import {
  axisDirection, bodyDimensions, clearBodyTransform, componentAlong, nextConstraintOrientation,
  offsetInPlane, scaleBodyDimension, setBodyTransformValue,
} from '../commands/transforms'
import { numericInput, numericKey, parseLength } from '../commands/numeric-input'
import {
  adjustSelection, adjustmentValue, applyMove, pointerAdjustment, resolveVertexMove,
  type AdjustmentGesture, type MoveModifiers, type ObjectAdjustment, type Point, type VertexMove,
} from '../commands/modal-transform'
import { exerciseScenario } from '../exercises/initial-scene'
import { useExerciseDraft, useSaveExerciseDraft } from '../../quiz/exercise-draft'
import { ItemPanel } from './item-panel'
import { ScaleReadout, viewLabel } from './overlays'
import { NavigationGizmo } from './navigation-gizmo'
import { TransformGizmo } from './transform-gizmo'

const shortcuts: Record<string, Action> = {
  Numpad1: 'front', Numpad3: 'right', Numpad7: 'top', Numpad5: 'projection', NumpadDecimal: 'frame',
  Home: 'home', KeyA: 'all', KeyX: 'delete', F2: 'rename', KeyN: 'item',
  'shift-KeyA': 'add', 'shift-KeyC': 'reset', 'alt-KeyA': 'none', 'ctrl-KeyZ': 'undo', 'ctrl-KeyS': 'save',
  Enter: 'confirm', NumpadEnter: 'confirm', Escape: 'cancel',
}
const clearTransformKeys: Partial<Record<string, TransformProperty>> = { KeyG: 'location', KeyR: 'rotation', KeyS: 'scale' }
const originCommands: Record<OriginCommand, string> = {
  'origin-to-geometry': 'Origin to Geometry', 'geometry-to-origin': 'Geometry to Origin', 'origin-to-cursor': 'Origin to 3D Cursor',
}
const originOptions = Object.entries(originCommands) as [OriginCommand, string][]
type TransformCommand = 'move' | 'rotate' | 'scale'
type ObjectCommand = OriginCommand | 'duplicate' | `clear-${TransformProperty}`
type SearchCommand = TransformCommand | ObjectCommand
const transformOptions: [TransformCommand, string, string][] = [
  ['move', 'Move', 'G'], ['rotate', 'Rotate', 'R'], ['scale', 'Scale', 'S'],
]
const objectCommands: [ObjectCommand, string][] = [
  ['duplicate', 'Duplicate Objects'], ...originOptions,
  ['clear-location', 'Clear Location'], ['clear-rotation', 'Clear Rotation'], ['clear-scale', 'Clear Scale'],
]
const clearOptions: [`clear-${TransformProperty}`, string, string][] = [
  ['clear-location', 'Location', 'Alt + G'],
  ['clear-rotation', 'Rotation', 'Alt + R'],
  ['clear-scale', 'Scale', 'Alt + S'],
]
const orientations = ['Global', 'Local'] as const
const snapTargets = ['Increment', 'Grid', ...geometrySnapTargets] as const
const snapTargetIcons = { Increment: Grid2X2, Grid: Grid3X3, Vertex: CircleDot, Edge: Minus, Face: Square }

type Menu = 'add' | 'context' | 'context-origin' | 'delete' | 'rename' | 'orientation'
  | 'object' | 'mesh' | 'transform' | 'set-origin' | 'clear' | 'select' | 'search' | 'snap'
  | 'mode' | 'view' | 'viewpoint' | 'pivot' | null

type ScaleGuide = { center: Point; pointer: Point }

const planeNames: Record<MoveAxis, string> = { X: 'YZ', Y: 'XZ', Z: 'XY' }

const moveAxisKeys: Partial<Record<string, MoveAxis>> = { KeyX: 'X', KeyY: 'Y', KeyZ: 'Z' }

const selectionControls = {
  vertex: { label: 'Vertex Select', icon: CircleDot },
  edge: { label: 'Edge Select', icon: Minus },
  face: { label: 'Face Select', icon: Square },
}

const viewpointsForMenu: [Viewpoint, string, string][] = [
  ['front', 'Front', 'Numpad 1'], ['back', 'Back', 'Ctrl Numpad 1'], ['right', 'Right', 'Numpad 3'],
  ['left', 'Left', 'Ctrl Numpad 3'], ['top', 'Top', 'Numpad 7'], ['bottom', 'Bottom', 'Ctrl Numpad 7'],
]
const oppositeViewpoints: Partial<Record<string, Viewpoint>> = { Numpad1: 'back', Numpad3: 'left', Numpad7: 'bottom' }
const orbitKeys: Partial<Record<string, [number, number]>> = {
  Numpad2: [0, -Math.PI / 12], Numpad8: [0, Math.PI / 12],
  Numpad4: [-Math.PI / 12, 0], Numpad6: [Math.PI / 12, 0],
}
const viewportTools = [
  { id: 'select', label: 'Select Box', Icon: SquareDashed }, { id: 'cursor', label: 'Cursor', Icon: Crosshair },
  { id: 'move', label: 'Move', Icon: Move }, { id: 'rotate', label: 'Rotate', Icon: Rotate3D },
  { id: 'scale', label: 'Scale', Icon: Scaling },
] as const

type ActiveTool = 'select' | 'cursor' | TransformCommand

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
  const scenario = exerciseScenario(goal)
  const { precision, geometrySnapExercise, duplicateExercise, propertyInView, moveExercise, grabExercise, boxExercise } = scenario
  const restored = useExerciseDraft(draftId, () => {
    const pendingScale = goal === 'confirm' || goal === 'cancel'
    const start = scenario.start()
    return {
      ...start, cursor: start.cursor as CursorPosition,
      orientation: 'Global' as TransformOrientation,
      pivot: 'Median Point' as PivotPoint,
      snapEnabled: false, absoluteSnap: false, snapTarget: 'Increment' as SnapTarget,
      item: false, itemLocal: true, activeId: undefined as number | undefined, toolbar: true,
      tool: 'select' as ActiveTool, overlays: true, navigation: true, wireframe: false,
      xRay: false, selectedVertices: [] as string[], vertexMove: null as VertexMove | null,
      adjustment: (pendingScale ? { operation: 'scale', axis: null, exclude: false, input: '', pointerValue: 1.4 } : null) as ObjectAdjustment | null,
      menu: null as Menu | 'scale', input: '',
      mouseScale: undefined as number | undefined,
      meshOpen: false, menuAnchor: null as Point | null, status: '',
      nextId: 3,
    }
  }, restore)
  const [bodies, setBodies] = useState(restored.bodies)
  const [view, setView] = useState(restored.view)
  const [cursor, setCursor] = useState(restored.cursor)
  const [orientation, setOrientation] = useState(restored.orientation ?? 'Global')
  const [pivot, setPivot] = useState(restored.pivot ?? 'Median Point')
  const [activeId, setActiveId] = useState(restored.activeId)
  const [toolbar, setToolbar] = useState(restored.toolbar ?? true)
  const [tool, setTool] = useState(restored.tool ?? 'select')
  const [overlays, setOverlays] = useState(restored.overlays ?? true)
  const [navigation, setNavigation] = useState(restored.navigation ?? true)
  const [wireframe, setWireframe] = useState(restored.wireframe ?? false)
  const [itemLocal, setItemLocal] = useState(restored.itemLocal ?? true)
  const [snapEnabled, setSnapEnabled] = useState(restored.snapEnabled ?? false)
  const [absoluteSnap, setAbsoluteSnap] = useState(restored.absoluteSnap ?? false)
  const [snapTarget, setSnapTarget] = useState(restored.snapTarget ?? 'Increment')
  const [item, setItem] = useState(restored.item)
  const [editMode, setEditMode] = useState(restored.editMode ?? goal.startsWith('mesh-'))
  const [xRay, setXRay] = useState(restored.xRay ?? false)
  const [selectedVertices, setSelectedVertices] = useState(restored.selectedVertices ?? [])
  const [vertexMove, setVertexMove] = useState<VertexMove | null>(() => restored.vertexMove ? {
    ...restored.vertexMove, anchor: null, baseDistance: restored.vertexMove.distance, baseOffset: restored.vertexMove.offset,
  } : null)
  const currentMove = useRef(vertexMove)
  const [adjustment, setAdjustment] = useState<ObjectAdjustment | null>(() => restored.adjustment ?? (restored.menu === 'scale'
    ? { operation: 'scale', axis: null, exclude: false, input: restored.input, pointerValue: restored.mouseScale,
      vertices: restored.editMode ? restored.selectedVertices : undefined }
    : null))
  const currentAdjustment = useRef(adjustment)
  const [box, setBox] = useState<ReturnType<typeof selectionBounds> | null>(null)
  const [boxSelectArmed, setBoxSelectArmed] = useState(false)
  const [selectionMode, setSelectionMode] = useState(restored.selectionMode ?? 'vertex')
  const [menu, setMenu] = useState<Menu>(restored.menu === 'scale' ? null : restored.menu)
  const contextMenuOpen = menu === 'context' || menu === 'context-origin'
  const sceneMenuOpen = menu === 'object' || menu === 'mesh' || menu === 'transform' || menu === 'set-origin' || menu === 'clear'
  const originSubmenuOpen = menu === 'set-origin' || menu === 'context-origin'
  const deselectRequiresShortcut = goal === 'none' && !done
  const [input, setInput] = useState(restored.input)
  const [guide, setGuide] = useState<ScaleGuide | null>(null)
  const [meshOpen, setMeshOpen] = useState(restored.meshOpen)
  const [menuAnchor, setMenuAnchor] = useState(restored.menuAnchor)
  const [status, setStatus] = useState(restored.status)
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 })
  const history = useRef(restored.history)
  const nextId = useRef(restored.nextId)
  const sceneRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const popupRef = useRef<HTMLDivElement>(null)
  const snapMenuRef = useRef<HTMLButtonElement>(null)
  const enteredEdit = useRef(restored.editMode)
  const pointer = useRef<Point | null>(null)
  const adjustmentGesture = useRef<AdjustmentGesture | null>(null)
  const graded = useRef(false)
  const drag = useRef<{ x: number; y: number; distance: number; mode: 'orbit' | 'pan' | 'zoom'; pointerId: number } | null>(null)
  const suppressPick = useRef(false)
  const boxStart = useRef<{ point: Point; pointerId: number; usedShortcut: boolean } | null>(null)
  const wheelGesture = useRef<{ time: number; start: number } | null>(null)
  const visibleBodies = bodies.filter(body => !body.hidden)
  const sceneBodies = bodiesWithCopies(visibleBodies, vertexMove?.copies)
  const selected = sceneBodies.find(body => body.selected && body.id === activeId) ?? sceneBodies.find(body => body.selected)
  const movePreview = vertexMove ? resolveVertexMove(vertexMove, selected) : null
  const adjustmentPreview = adjustment && adjustmentValue(adjustment)
  const adjustmentPivot = (active: ObjectAdjustment) =>
    selected && transformPivot(pivot, bodies, selected, cursor, active.vertices)
  const adjustmentCenter = (body: Body, active: ObjectAdjustment, width: number, height: number) =>
    worldScreenPosition(adjustmentPivot(active) ?? meshPointPosition(body, active.vertices?.[0] ?? ''), view, width, height)
  let rendered = sceneBodies
  if (vertexMove && movePreview?.offset.some(value => Math.abs(value) > 0.000001)) {
    rendered = sceneBodies.map(body => body.selected && (!editMode || body.id === selected?.id) ? applyMove(body, vertexMove, movePreview.offset) : body)
  } else if (adjustment && adjustmentPreview !== null) {
    rendered = adjustSelection(visibleBodies, selected, view, adjustment, adjustmentPreview, adjustmentPivot(adjustment), pivot === 'Individual Origins')
  }
  const renderedSelection = rendered.find(body => body.id === selected?.id)

  useLayoutEffect(() => {
    const scene = sceneRef.current
    if (isPresent && scene && !scene.contains(document.activeElement)) scene.focus({ preventScroll: true })
  }, [isPresent])

  useLayoutEffect(() => {
    const stage = stageRef.current
    if (!stage || typeof ResizeObserver === 'undefined') return
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = stage
      setStageSize(previous => previous.width === width && previous.height === height ? previous : { width, height })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(stage)
    return () => observer.disconnect()
  }, [])
  useSaveExerciseDraft(draftId, {
    bodies, view, cursor, orientation, pivot, activeId, toolbar, tool, overlays, navigation, wireframe, itemLocal,
    snapEnabled, absoluteSnap, snapTarget, item, editMode, xRay, selectedVertices, vertexMove, adjustment, selectionMode,
    menu, input, meshOpen, menuAnchor, status,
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
    if (!next) {
      adjustmentGesture.current = null
      setGuide(null)
    }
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
    if (menu && menu !== 'mode') return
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
      if (!enteredEdit.current && selected && !goal.startsWith('shortcut-') && !goal.startsWith('xray-')) {
        setSelectedVertices(meshVertexIds(selected))
      }
      enteredEdit.current = true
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
    const active = start.find(body => body.selected && body.id === activeId) ?? start.find(body => body.selected)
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
        setView(previous => frameBodies(previous, next.filter(body => !body.hidden), width / height))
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
    if (editMode || !selected || currentMove.current || currentAdjustment.current) return
    const duplicate = duplicateSelectedObjects(bodies, nextId.current)
    nextId.current = duplicate.nextId
    setActiveId(duplicate.copies.find(body => body.sourceId === selected.id)?.id)
    closeMenu()
    setStatus('')
    updateVertexMove({ vertex: '', axis: null, anchor: pointer.current, input: '', distance: 0, copies: duplicate.copies })
  }

  function startMove(axis: MoveAxis | null = null) {
    const vertices = editMode && selected ? selectedVertices.filter(vertex => meshVertexIds(selected).includes(vertex)) : []
    const vertex = editMode ? vertices[0] : ''
    if (!selected || vertex === undefined) {
      setStatus(editMode ? 'Zaznacz element siatki, który chcesz przesunąć.' : 'Najpierw zaznacz obiekt.')
      return false
    }
    cancelBoxSelection()
    setStatus('')
    updateVertexMove({ vertex, vertices: editMode ? vertices : undefined, axis, constraintOrientation: axis ? orientation : undefined,
      anchor: pointer.current, input: '', distance: 0 })
    return true
  }

  function handleVertexMoveKey(event: globalThis.KeyboardEvent) {
    const move = currentMove.current
    if (event.code === 'KeyG' && !move && !menu) {
      if (!event.repeat) startMove()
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
      const constraintOrientation = nextConstraintOrientation(sameAxis, move.constraintOrientation, orientation)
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
      if (!event.repeat) startAdjustment(operation)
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
      cancelAdjustment(true)
    } else if (event.code === 'Enter' || event.code === 'NumpadEnter') {
      if (!event.repeat) confirmObjectAdjustment(active, true)
    } else if (numericKey.test(event.key)) {
      setStatus('')
      updateAdjustment({ ...active, input: numericInput(active.input, event.key) })
    }
    return true
  }

  function startAdjustment(operation: ObjectAdjustment['operation'], axis: MoveAxis | null = null) {
    if (!selected || (editMode && !selectedVertices.length)) {
      setStatus(editMode ? 'Najpierw zaznacz elementy siatki.' : 'Najpierw zaznacz obiekt.')
      return false
    }
    cancelBoxSelection()
    setStatus('')
    const active: ObjectAdjustment = { operation, axis, constraintOrientation: axis ? orientation : undefined,
      exclude: false, input: '', vertices: editMode ? selectedVertices : undefined }
    updateAdjustment(active)
    const stage = stageRef.current
    if (stage?.clientWidth && stage.clientHeight && pointer.current) {
      const center = adjustmentCenter(selected, active, stage.clientWidth, stage.clientHeight)
      adjustmentGesture.current = { center, anchor: pointer.current, base: operation === 'scale' ? 1 : 0 }
      setGuide({ center, pointer: pointer.current })
    }
    return true
  }

  function cancelAdjustment(viaKeyboard: boolean) {
    if (viaKeyboard && currentAdjustment.current?.operation === 'scale' && !editMode) mark('cancel')
    updateAdjustment(null)
    setStatus('')
  }

  function confirmObjectAdjustment(active: ObjectAdjustment, viaKeyboard: boolean) {
    if (goal === 'confirm' && !done && !viaKeyboard) {
      setStatus('W tym ćwiczeniu zatwierdź klawiszem.')
      return
    }
    const value = adjustmentValue(active)
    if (value === null) {
      setStatus(active.operation === 'rotate' ? 'Wpisz kąt obrotu.' : 'Wpisz mnożnik skali od 0,01 do 8.')
      return
    }
    updateAdjustment(null)
    let updated = selected
    const changed = active.operation === 'rotate' ? value % 360 !== 0 : value !== 1
    if (changed) {
      const next = adjustSelection(bodies, selected, view, active, value, adjustmentPivot(active), pivot === 'Individual Origins')
      updated = next.find(body => body.id === selected?.id)
      change(next)
    }
    if (editMode) return
    if (active.operation === 'scale') {
      if (viaKeyboard) mark('confirm')
      if (changed && (numericScale === undefined || (active.input && !active.axis && value === numericScale))) mark('scale')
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
    const current = bodyDimensions(selected)[moveAxes.indexOf(axis)]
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

  function setTransform(property: TransformProperty, axis: MoveAxis, input: string) {
    if (!isPresent || !selected || menu || currentMove.current || currentAdjustment.current || !input.trim()) return false
    const value = property === 'location' ? parseLength(input) : Number(input.replace(',', '.').replace(/°$/, '').trim())
    if (!Number.isFinite(value) || (property === 'scale' && value <= 0)) {
      setStatus('Wpisz poprawną wartość transformacji.')
      return false
    }
    if (editMode && !selectedVertices.length) return false
    const next = editMode ? setMeshSelectionPosition(selected, selectedVertices, axis, value, itemLocal)
      : setBodyTransformValue(selected, property, axis, value)
    if (next !== selected) change(bodies.map(body => body.id === selected.id ? next : body))
    setStatus('')
    sceneRef.current?.focus({ preventScroll: true })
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
    else if (command === 'clear-location' || command === 'clear-rotation' || command === 'clear-scale') {
      const property = command.slice(6) as TransformProperty
      closeMenu()
      clearTransform(property)
    } else applyOriginCommand(command)
  }

  function applyTransformCommand(command: TransformCommand) {
    closeMenu()
    if (command === 'move') startMove()
    else startAdjustment(command)
  }

  function applySearchCommand(command: SearchCommand) {
    if (command === 'move' || command === 'rotate' || command === 'scale') applyTransformCommand(command)
    else applyObjectCommand(command)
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
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLButtonElement && event.key === 'Tab') return
      if (event.target instanceof Node && !sceneRef.current?.contains(event.target)) return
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
      if (event.shiftKey && !event.altKey && !event.metaKey && event.code === 'Tab') {
        event.preventDefault()
        event.stopPropagation()
        if (event.repeat) return
        if (event.ctrlKey) toggleHeaderMenu('snap', snapMenuRef.current ?? undefined)
        else toggleSnap(event)
        return
      }
      if (!editMode && event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey && event.code === 'KeyD') {
        event.preventDefault()
        event.stopPropagation()
        if (!event.repeat) startDuplicate()
        return
      }
      if (event.key === 'Control' || event.key === 'Shift') refreshMovePreview(event)
      if (currentMove.current && (event.code === 'Enter' || event.code === 'NumpadEnter') &&
        (event.ctrlKey || event.shiftKey) && !event.altKey && !event.metaKey) {
        event.preventDefault()
        event.stopPropagation()
        if (!event.repeat) confirmVertexMove()
        return
      }
      const shiftConstraint = moveAxisKeys[event.code] && (currentAdjustment.current || currentMove.current)
      if ((event.shiftKey && event.key !== '+' && !shiftConstraint) || event.ctrlKey || event.altKey || event.metaKey) return
      if (handleObjectAdjustmentKey(event) || handleVertexMoveKey(event)) {
        event.preventDefault()
        event.stopPropagation()
        return
      }
      if ((event.code === 'KeyB' && (!editMode || selected) && !menu && !currentMove.current && !boxStart.current) ||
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
    window.addEventListener('keyup', releaseModifier)
    function moveOutsideStage(event: globalThis.PointerEvent) {
      const stage = stageRef.current
      if ((!currentMove.current && !currentAdjustment.current) || !event.isPrimary || event.pointerType !== 'mouse' ||
        !stage || !(event.target instanceof Node) || stage.contains(event.target)) return
      const rect = stage.getBoundingClientRect()
      const location = { x: event.clientX - rect.left, y: event.clientY - rect.top }
      if (currentMove.current) updateMovePreview(location, rect.width, rect.height, event)
      else updateAdjustmentPreview(location, rect.width, rect.height, event)
    }
    window.addEventListener('pointermove', moveOutsideStage)
    return () => {
      window.removeEventListener('keydown', handleViewportShortcut, true)
      window.removeEventListener('keyup', releaseModifier)
      window.removeEventListener('pointermove', moveOutsideStage)
    }
  })

  function change(next: Body[]) {
    history.current.push(bodies)
    setBodies(next)
  }

  const canEditOutliner = isPresent && !editMode && !vertexMove && !adjustment && !menu && !boxSelectArmed

  function selectFromOutliner(ids: Set<number>, nextActive?: number) {
    if (!canEditOutliner || !ids.size && deselectRequiresShortcut) return
    setBodies(bodies.map(body => ({ ...body, selected: !body.hidden && ids.has(body.id) })))
    setActiveId(nextActive)
    setSelectedVertices([])
    enteredEdit.current = false
    if (ids.size === 1) mark('select')
  }

  function toggleObjectVisibility(id: number) {
    if (!canEditOutliner || deselectRequiresShortcut && selected?.id === id && !bodies.some(body => body.id !== id && body.selected)) return
    change(bodies.map(body => body.id === id ? { ...body, hidden: !body.hidden, selected: false } : body))
  }

  function deleteSelectedObjects() {
    if (!selected) return
    change(bodies.filter(body => !body.selected))
    setSelectedVertices([])
    mark('delete')
  }

  function renameObject(body: Body, rawName: string) {
    const newName = rawName.trim()
    if (!newName || newName === body.name) return false
    const used = new Set(bodies.filter(candidate => candidate.id !== body.id).map(candidate => candidate.name))
    const name = nextObjectName(newName, used)
    if (name === body.name) return false
    change(bodies.map(candidate => candidate.id === body.id ? { ...candidate, name } : candidate))
    if (body.id === 1) mark('rename')
    return true
  }

  function useMenu(next: Menu, anchor?: Point) {
    const stage = stageRef.current
    const canvas = stage?.querySelector('canvas')
    const location = anchor ?? pointer.current ?? { x: (canvas?.clientWidth ?? 0) / 2, y: (canvas?.clientHeight ?? 0) / 2 }
    setStatus('')
    setMenu(next)
    setMenuAnchor(location)
    setMeshOpen(next === 'add' && editMode)
    setInput(next === 'rename' ? selected?.name ?? '' : '')
  }

  function toggleHeaderMenu(next: 'object' | 'mesh' | 'orientation' | 'snap' | 'select' | 'add' | 'mode' | 'view' | 'pivot',
    button?: HTMLButtonElement) {
    if (currentMove.current || currentAdjustment.current) return
    if (menu === next || (next === 'view' && menu === 'viewpoint') || ((next === 'object' || next === 'mesh') && sceneMenuOpen)) {
      closeMenu()
      return
    }
    const stage = stageRef.current
    const x = stage && button ? button.getBoundingClientRect().left - stage.getBoundingClientRect().left : 5
    useMenu(next, { x, y: 5 })
  }

  function closeMenu() {
    setMenu(null)
    sceneRef.current?.focus({ preventScroll: true })
  }

  function apply(shape?: Shape, deleteMode = selectionMode) {
    if (menu === 'add' && shape) {
      if (editMode && selected) {
        const next = addMeshPrimitive(selected, shape, cursor)
        const existing = new Set(meshVertexIds(selected))
        change(bodies.map(body => body.id === selected.id ? next : body))
        setSelectedVertices(meshVertexIds(next).filter(vertex => !existing.has(vertex)))
      } else {
        const [x, height, y] = cursorWorld(cursor)
        const id = nextId.current++
        const name = nextObjectName(shape, new Set(bodies.map(body => body.name)))
        change([...bodies.map(body => ({ ...body, selected: false })), {
          id, shape, name, x, y, height, scale: 1, selected: true,
        }])
        setActiveId(id)
        setSelectedVertices([])
      }
    } else if (menu === 'delete' && selected) {
      if (editMode) {
        change(bodies.map(body => body.id === selected.id ? deleteMeshElements(body, selectedVertices, deleteMode) : body))
        setSelectedVertices([])
      } else deleteSelectedObjects()
    } else if (menu === 'rename' && selected) {
      if (!renameObject(selected, input)) {
        setStatus('Wpisz inną nazwę obiektu.')
        return
      }
    } else return
    if (menu === 'add' && !editMode) mark('add')
    closeMenu()
    return true
  }

  function navigateTo(direction: Viewpoint) {
    setView(previous => setViewpoint(previous, direction))
    if (direction === 'front' || direction === 'right' || direction === 'top') mark(direction)
  }

  function invertSelection() {
    if (editMode && selected) {
      const current = new Set(selectedVertices)
      setSelectedVertices(meshVertexIds(selected).filter(vertex => !current.has(vertex)))
    } else if (!editMode) {
      const next = new Set(visibleBodies.filter(body => !body.selected).map(body => body.id))
      if (!next.size && deselectRequiresShortcut) return
      setBodies(bodies.map(body => ({ ...body, selected: next.has(body.id) })))
    }
  }

  function perform(action: Action) {
    setStatus('')
    switch (action) {
      case 'orbit': setView(previous => orbitView(previous, 0.45, 0)); break
      case 'pan': setView(previous => ({ ...previous, x: previous.x + 0.7 })); break
      case 'zoom': setView(previous => zoomView(previous, 0.83)); break
      case 'front':
      case 'right':
      case 'top': navigateTo(action); return
      case 'projection': setView(previous => ({ ...previous, ortho: !previous.ortho })); break
      case 'frame':
      case 'home':
      case 'reset': {
        const framed = action === 'frame' ? visibleBodies.filter(body => body.selected) : visibleBodies
        if (action === 'frame' && !framed.length) return
        const stage = stageRef.current
        const aspect = stage?.clientWidth && stage.clientHeight ? stage.clientWidth / stage.clientHeight : 16 / 9
        wheelGesture.current = null
        if (action === 'frame' && editMode && selected) {
          setView(previous => framePoints(previous, selectedVertices.map(vertex => meshPointPosition(selected, vertex)), aspect))
        } else setView(previous => frameBodies(previous, framed, aspect))
        if (action === 'reset') setCursor([0, 0])
        break
      }
      case 'select':
        if (!visibleBodies.length) return
        setBodies(bodies.map(body => ({ ...body, selected: body.id === visibleBodies[0].id })))
        break
      case 'all':
      case 'none':
        if (editMode) {
          setSelectedVertices(action === 'all' && selected ? meshVertexIds(selected) : [])
          return
        }
        setBodies(bodies.map(body => ({ ...body, selected: action === 'all' && !body.hidden })))
        break
      case 'add':
        useMenu('add')
        return
      case 'delete':
      case 'rename':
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
          if (first) applySearchCommand(first[0])
          return
        }
        if (!menu || menu === 'add' || contextMenuOpen) return
        apply()
        return
      }
      case 'cancel': {
        if (!menu) return
        closeMenu()
        return
      }
    }
    mark(action)
  }

  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!isPresent || currentMove.current || currentAdjustment.current) return
    if (event.repeat || event.metaKey) return
    const editing = event.target instanceof HTMLInputElement
    const enter = event.code === 'Enter' || event.code === 'NumpadEnter'
    if (editing && !enter && event.code !== 'Escape') return
    if (event.target instanceof HTMLButtonElement && enter) return
    if (!editing && !menu && !event.altKey && !event.shiftKey) {
      if (event.ctrlKey && event.code === 'KeyI') {
        event.preventDefault()
        event.stopPropagation()
        invertSelection()
        return
      }
      const direction = event.ctrlKey && oppositeViewpoints[event.code]
      if (direction) {
        event.preventDefault()
        event.stopPropagation()
        navigateTo(direction)
        return
      }
      if (!event.ctrlKey && event.code === 'KeyT') {
        event.preventDefault()
        event.stopPropagation()
        setToolbar(previous => !previous)
        return
      }
      if (!event.ctrlKey && (event.code === 'NumpadAdd' || event.code === 'NumpadSubtract')) {
        event.preventDefault()
        event.stopPropagation()
        setView(previous => zoomView(previous, event.code === 'NumpadAdd' ? 0.83 : 1 / 0.83))
        mark('zoom')
        return
      }
      const orbit = !event.ctrlKey && orbitKeys[event.code]
      if (orbit) {
        event.preventDefault()
        event.stopPropagation()
        setView(previous => orbitView(previous, ...orbit))
        mark('orbit')
        return
      }
    }
    if (!editing && event.code === 'F3' && !event.altKey && !event.ctrlKey && !event.shiftKey) {
      event.preventDefault()
      event.stopPropagation()
      useMenu('search')
      return
    }
    const propertyToClear = !editMode && !menu && event.altKey && !event.ctrlKey && !event.shiftKey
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
        const rect = event.currentTarget.getBoundingClientRect()
        updateAdjustmentPreview({ x: event.clientX - rect.left, y: event.clientY - rect.top }, rect.width, rect.height, event)
        confirmObjectAdjustment(currentAdjustment.current, false)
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
    if (!boxSelectArmed && tool === 'cursor' && event.button === 0 && event.pointerType !== 'touch') {
      const rect = event.currentTarget.getBoundingClientRect()
      event.preventDefault()
      suppressPick.current = true
      setCursor(cursorAtPointer(visibleBodies, cursor, view, rect.width, rect.height, event.clientX - rect.left, event.clientY - rect.top))
      return
    }
    if ((boxSelectArmed || event.pointerType !== 'touch') && event.button === 0) {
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
    drag.current = { x: event.clientX, y: event.clientY, distance: 0,
      mode: event.shiftKey ? 'pan' : event.ctrlKey ? 'zoom' : 'orbit', pointerId: event.pointerId }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function updateMovePreview(location: Point, width: number, height: number, modifiers?: MoveModifiers, enabled = snapEnabled) {
    const previous = pointer.current
    pointer.current = location
    const move = currentMove.current
    if (!move || move.input || !selected || width <= 0 || height <= 0) return
    updateVertexMove(previewMove(move, {
      selected, sceneBodies, view, width, height, previous, location, modifiers, enabled, snapTarget, absoluteSnap,
    }))
  }

  function pointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!isPresent || !event.isPrimary) return
    const rect = event.currentTarget.getBoundingClientRect()
    const location = { x: event.clientX - rect.left, y: event.clientY - rect.top }
    if (currentMove.current) {
      updateMovePreview(location, rect.width, rect.height, event)
      return
    }
    if (currentAdjustment.current) {
      updateAdjustmentPreview(location, rect.width, rect.height, event)
      return
    }
    pointer.current = location
    if (boxStart.current?.pointerId === event.pointerId) {
      setBox(selectionBounds(boxStart.current.point, location))
      return
    }
    const state = drag.current
    if (!state || state.pointerId !== event.pointerId) return
    const dx = event.clientX - state.x, dy = event.clientY - state.y
    if (!dx && !dy) return
    state.x = event.clientX
    state.y = event.clientY
    state.distance += Math.hypot(dx, dy)
    setView(previous => state.mode === 'orbit' ? orbitView(previous, -dx * 0.012, dy * 0.012)
      : state.mode === 'zoom' ? zoomView(previous, Math.exp(dy * 0.009)) : panView(previous, dx, dy, rect.height))
  }

  function updateAdjustmentPreview(location: Point, width: number, height: number, modifiers?: MoveModifiers) {
    pointer.current = location
    const active = currentAdjustment.current
    if (!active || !selected || width <= 0 || height <= 0) return
    const gesture = adjustmentGesture.current ?? {
      center: adjustmentCenter(selected, active, width, height), anchor: location,
      base: active.pointerValue ?? (active.operation === 'scale' ? 1 : 0),
    }
    adjustmentGesture.current = gesture
    setGuide({ center: gesture.center, pointer: location })
    if (!active.input) updateAdjustment({
      ...active, pointerValue: pointerAdjustment(active.operation, gesture, location, Boolean(modifiers?.shiftKey)),
    })
  }

  function gizmoCoordinates(event: PointerEvent<HTMLButtonElement>) {
    const rect = stageRef.current?.getBoundingClientRect()
    if (!rect) return
    return { point: { x: event.clientX - rect.left, y: event.clientY - rect.top }, width: rect.width, height: rect.height }
  }

  function beginGizmo(axis: MoveAxis, event?: PointerEvent<HTMLButtonElement>) {
    if (tool !== 'move' && tool !== 'rotate' && tool !== 'scale' || menu || currentMove.current || currentAdjustment.current) return false
    const location = event && gizmoCoordinates(event)
    if (location) pointer.current = location.point
    sceneRef.current?.focus({ preventScroll: true })
    return tool === 'move' ? startMove(axis) : startAdjustment(tool, axis)
  }

  function moveGizmo(event: PointerEvent<HTMLButtonElement>) {
    const location = gizmoCoordinates(event)
    if (!location) return
    if (currentMove.current) updateMovePreview(location.point, location.width, location.height, event)
    else if (currentAdjustment.current) updateAdjustmentPreview(location.point, location.width, location.height, event)
  }

  function finishGizmo(confirmed: boolean) {
    if (currentMove.current) {
      if (confirmed) confirmVertexMove()
      else cancelVertexMove()
    } else if (currentAdjustment.current) {
      if (confirmed) confirmObjectAdjustment(currentAdjustment.current, false)
      else cancelAdjustment(false)
    }
  }

  function pointerUp(event: PointerEvent<HTMLCanvasElement>) {
    const released = isPresent && event.type === 'pointerup'
    const start = boxStart.current
    if (start?.pointerId === event.pointerId) {
      cancelBoxSelection()
      if (!released) return
      const rect = event.currentTarget.getBoundingClientRect()
      const end = { x: event.clientX - rect.left, y: event.clientY - rect.top }
      if (!editMode) {
        if (Math.hypot(end.x - start.point.x, end.y - start.point.y) < 4 && !start.usedShortcut) return
        suppressPick.current = true
        if (Math.hypot(end.x - start.point.x, end.y - start.point.y) < 4) return
        const ids = objectsInBox(visibleBodies, view, rect.width, rect.height, selectionBounds(start.point, end))
        const next = bodies.map(body => ({ ...body,
          selected: event.ctrlKey ? body.selected && !ids.has(body.id) : ids.has(body.id) || Boolean(event.shiftKey && body.selected),
        }))
        if (deselectRequiresShortcut && !next.some(body => body.selected)) return
        setBodies(next)
        if (next.filter(body => body.selected).length === 1) mark('select')
        return
      }
      if (!selected) return
      if (Math.hypot(end.x - start.point.x, end.y - start.point.y) < 4) {
        if (start.usedShortcut) return
        const picked = pickMeshElement(selected, view, rect.width, rect.height, end.x, end.y, selectionMode, xRay || wireframe)
        setSelectedVertices(event.shiftKey ? picked.every(id => selectedVertices.includes(id))
          ? selectedVertices.filter(id => !picked.includes(id)) : [...new Set([...selectedVertices, ...picked])] : picked)
        setStatus('')
        if (selectionMode === 'vertex' && event.shiftKey && selectedVertices.length &&
          picked.some(vertex => !selectedVertices.includes(vertex))) {
          mark('shortcut-extend-selection')
        }
        return
      }
      const bounds = selectionBounds(start.point, end)
      const vertices = meshScreenVertices(selected, view, rect.width, rect.height)
      const picks = vertices.filter(vertex => (xRay || wireframe || vertex.visible) && vertex.x >= bounds.left && vertex.x <= bounds.right &&
        vertex.y >= bounds.top && vertex.y <= bounds.bottom)
      const ids = picks.map(vertex => vertex.id)
      const result = event.ctrlKey ? selectedVertices.filter(id => !ids.includes(id)) :
        event.shiftKey ? [...new Set([...selectedVertices, ...ids])] : ids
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
  const sceneMenuLabel = editMode ? 'Mesh' : 'Object'
  const canTransform = Boolean(selected && (!editMode || selectedVertices.length))
  const searchCommands: [SearchCommand, string][] = [
    ...transformOptions.map(([command, title]): [TransformCommand, string] => [command, title]),
    ...(editMode ? [] : objectCommands),
  ]
  const matchingCommands = menu === 'search'
    ? searchCommands.filter(([, title]) => title.toLowerCase().includes(input.trim().toLowerCase())) : []
  const gizmoPoint = selected && transformPivot(pivot, sceneBodies, selected, cursor, editMode ? selectedVertices : undefined)

  return <SimulatorWorkspace outliner={<Outliner bodies={bodies} activeId={selected?.id} editable={canEditOutliner}
    onSelect={selectFromOutliner} onVisibility={toggleObjectVisibility} onDelete={deleteSelectedObjects} onUndo={() => perform('undo')}
    onRename={(id, name) => {
      const body = bodies.find(candidate => candidate.id === id)
      if (canEditOutliner && body && !body.hidden) renameObject(body, name)
    }} />}>
  <div ref={sceneRef} className="practice-scene" tabIndex={0} aria-label="Obszar treningowy 3D"
    onPointerEnter={event => {
      if (isPresent && event.pointerType === 'mouse' && !(document.activeElement instanceof HTMLInputElement)) sceneRef.current?.focus({ preventScroll: true })
    }} onKeyDown={keyDown}>
    <div className="practice-bar">
      <div className="viewport-primary-controls">
        <span className="viewport-editor-type" title="3D Viewport"><Box size={13} aria-hidden="true" /><ChevronDown size={9} aria-hidden="true" /></span>
        <button className="viewport-mode" type="button" aria-keyshortcuts="Tab" aria-expanded={menu === 'mode'}
          onClick={event => toggleHeaderMenu('mode', event?.currentTarget)}>
          {editMode ? 'Edit Mode' : 'Object Mode'} <ChevronDown size={11} aria-hidden="true" />
        </button>
        {editMode && <div className="viewport-selection-modes" role="group" aria-label="Tryb zaznaczania siatki">
          {meshSelectionModes.map((mode, index) => {
            const { label, icon: Icon } = selectionControls[mode]
            return <button key={mode} type="button" aria-label={label} aria-pressed={selectionMode === mode}
              aria-keyshortcuts={String(index + 1)} title={`${label} (${index + 1})`} onClick={() => selectMeshMode(mode)}>
              <Icon size={13} aria-hidden="true" />
            </button>
          })}
        </div>}
        <button className="viewport-header-menu" type="button" aria-expanded={menu === 'view' || menu === 'viewpoint'}
          onClick={event => toggleHeaderMenu('view', event?.currentTarget)}>View</button>
        <button className="viewport-header-menu" type="button" aria-expanded={menu === 'select'}
          onClick={event => toggleHeaderMenu('select', event?.currentTarget)}>Select</button>
        <button className="viewport-header-menu" type="button" aria-expanded={menu === 'add'}
          onClick={event => toggleHeaderMenu('add', event?.currentTarget)}>Add</button>
        <button className="viewport-header-menu" type="button" aria-expanded={sceneMenuOpen}
          onClick={event => toggleHeaderMenu(editMode ? 'mesh' : 'object', event?.currentTarget)}>{sceneMenuLabel}</button>
      </div>
      <div className="viewport-transform-settings">
      <button className="viewport-header-menu viewport-setting" type="button"
        aria-label={`Transform Orientation: ${orientation}`} title="Transform Orientation"
        aria-expanded={menu === 'orientation'} onClick={event => toggleHeaderMenu('orientation', event?.currentTarget)}>
        {orientation} <ChevronDown size={10} aria-hidden="true" />
      </button>
      <button className="viewport-header-menu viewport-setting" type="button" title={`Transform Pivot Point: ${pivot}`}
        aria-label={`Transform Pivot Point: ${pivot}`} aria-expanded={menu === 'pivot'}
        onClick={event => toggleHeaderMenu('pivot', event?.currentTarget)}>
        <CircleDot size={13} aria-hidden="true" /><ChevronDown size={9} aria-hidden="true" />
      </button>
      <div className="viewport-snap-controls">
        <button className="viewport-header-menu" type="button" aria-label="Snap" aria-pressed={snapEnabled}
          aria-keyshortcuts="Shift+Tab" title="Snap (Shift + Tab)" onClick={toggleSnap}>
          <Magnet size={15} aria-hidden="true" />
        </button>
        <button ref={snapMenuRef} className="viewport-header-menu" type="button" aria-label="Snapping"
          aria-expanded={menu === 'snap'} aria-keyshortcuts="Control+Shift+Tab" title={`Snapping — ${snapTarget}`}
          onClick={event => toggleHeaderMenu('snap', event?.currentTarget)}>
          <SnapTargetIcon size={13} aria-hidden="true" /><ChevronDown size={11} aria-hidden="true" />
        </button>
      </div>
      </div>
      <div className="viewport-view-controls">
        <button type="button" title="Show Gizmos" aria-label="Show Gizmos" aria-pressed={navigation}
          onClick={() => setNavigation(!navigation)}><Move size={13} aria-hidden="true" /></button>
        <button type="button" title="Show Overlays" aria-label="Show Overlays" aria-pressed={overlays}
          onClick={() => setOverlays(!overlays)}><Layers size={13} aria-hidden="true" /></button>
        <button type="button" aria-label="X-Ray" aria-pressed={xRay} aria-keyshortcuts="Alt+Z" title="X-Ray (Alt + Z)" onClick={() => toggleXRay()}>
          <SquaresIntersect size={14} aria-hidden="true" />
        </button>
        <div className="viewport-shading" role="group" aria-label="Viewport Shading">
          <button type="button" title="Wireframe" aria-label="Wireframe" aria-pressed={wireframe}
            onClick={() => setWireframe(true)}><CircleDotDashed size={13} aria-hidden="true" /></button>
          <button type="button" title="Solid" aria-label="Solid" aria-pressed={!wireframe}
            onClick={() => setWireframe(false)}><Circle size={13} fill="currentColor" aria-hidden="true" /></button>
        </div>
      </div>
    </div>
    <div className={`practice-stage${item ? ' practice-stage-item' : ''}`} ref={stageRef}>
      <SceneDrawing bodies={rendered} view={view} grid cursor={cursor} editMode={editMode} overlays={overlays} wireframe={wireframe}
        activeId={selected?.id}
        selectionMode={selectionMode}
        vertexState={{ xRay: xRay || wireframe, selected: selectedVertices, bodyId: selected?.id }}
        snapPoint={vertexMove?.input ? undefined : vertexMove?.snapHit?.point}
        axisGuide={selected && constrainedAxis
          ? { axis: constrainedAxis, origin: meshPointPosition(selected, vertexMove?.vertex ?? ''),
            ...(excludedAxis ? { exclude: true } : {}), ...(localConstraint ? { localBody: selected } : {}) }
          : undefined}
        label={scenario.label(editMode)}
        className={boxSelectArmed || tool === 'cursor' ? 'practice-canvas practice-canvas-box' : 'practice-canvas'}
        onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp}
        onWheel={event => {
          if (!isPresent || !event.deltaY) return
          event.preventDefault()
          if (menu || currentMove.current || currentAdjustment.current) return
          const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 160 : 1
          const delta = Math.max(-180, Math.min(180, event.deltaY * unit))
          const { distance } = zoomView(view, Math.exp(delta * 0.002))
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
            cancelAdjustment(false)
            return
          }
          if (boxSelectArmed || boxStart.current) {
            cancelBoxSelection()
            return
          }
          if (event.shiftKey && !menu) {
            const rect = event.currentTarget.getBoundingClientRect()
            setCursor(cursorAtPointer(visibleBodies, cursor, view, rect.width, rect.height, event.clientX - rect.left, event.clientY - rect.top))
            return
          }
          if (!menu) perform('context')
          else closeMenu()
        }}
        onPick={(id, event) => {
          if (!isPresent || suppressPick.current || currentAdjustment.current) return
          if (menu) { closeMenu(); return }
          if (editMode || (deselectRequiresShortcut && id === null)) return
          const clicked = visibleBodies.find(body => body.id === id)
          if (id !== null && !clicked) return
          if (event?.shiftKey) {
            if (id === null) return
            const selectedNow = !clicked?.selected || selected?.id !== id
            if (!selectedNow && deselectRequiresShortcut && !bodies.some(body => body.id !== id && body.selected)) return
            setBodies(bodies.map(body => body.id === id ? { ...body, selected: selectedNow } : body))
            if (selectedNow) setActiveId(id)
          } else {
            setBodies(bodies.map(body => ({ ...body, selected: body.id === id })))
            setActiveId(id ?? undefined)
          }
          if (id !== selected?.id) {
            setSelectedVertices([])
            enteredEdit.current = false
          }
          if (id !== null) mark('select')
        }} />
      {box && <div className="viewport-selection-box" aria-hidden="true" style={{
        left: box.left, top: box.top, width: box.right - box.left, height: box.bottom - box.top,
      }} />}
      {adjustment?.operation === 'scale' && !adjustment.axis ? <ScaleReadout input={adjustment.input} factor={adjustmentPreview ?? 1} /> : overlays && <div className="viewport-caption">
        <span>{viewLabel(view)}</span>
        {selected && <span className="viewport-active-object">(1) Collection | {selected.name}</span>}
      </div>}
      {boxSelectArmed && <div className="viewport-move-readout" role="status">Box Select · przeciągnij ramkę</div>}
      {vertexMove && movePreview && <div className="viewport-move-readout" aria-label="Podgląd przesunięcia">
        {vertexMove.snapHit && !vertexMove.input ? <span>Snap · {snapTarget}</span> : vertexMove.axis ? <span>
          Przesunięcie {vertexMove.input || movePreview.distance.toFixed(4)} · {axisDescription} {vertexMove.axis}
        </span> : <span>{vertexMove.excludedAxis ? `Przesunięcie · ${planeDescription} ${planeNames[vertexMove.excludedAxis]}` : 'Swobodne przesunięcie'}</span>}
      </div>}
      {adjustment && (adjustment.operation === 'rotate' || adjustment.axis) && <div className="viewport-move-readout" aria-label={`Podgląd transformacji: ${adjustmentLabel.toLowerCase()}`}>
        <span>{adjustmentLabel}{adjustmentConstraint} · {adjustment.input || adjustmentPreview?.toFixed(2)}{adjustment.operation === 'rotate' ? '°' : ''}</span>
      </div>}
      {toolbar && <div className="viewport-tools" role="group" aria-label="Toolbar">
        {viewportTools.map(({ id, label, Icon }) => <button key={id} type="button" title={label} aria-label={label}
          aria-pressed={tool === id} onClick={() => { closeMenu(); setTool(id) }}><Icon size={15} aria-hidden="true" /></button>)}
      </div>}
      {navigation && !vertexMove && !adjustment && <NavigationGizmo view={view} select={navigateTo} projection={() => perform('projection')}
        zoom={() => perform('zoom')} finish={mark}
        drag={(mode, x, y) => setView(previous => mode === 'orbit' ? orbitView(previous, -x * 0.012, y * 0.012)
          : mode === 'pan' ? panView(previous, x, y, stageRef.current?.clientHeight ?? 0) : zoomView(previous, Math.exp(y * 0.012)))} />}
      {navigation && selected && canTransform && (tool === 'move' || tool === 'rotate' || tool === 'scale') &&
        <TransformGizmo tool={tool} view={view} width={stageSize.width} height={stageSize.height}
          point={gizmoPoint ?? meshPointPosition(selected, editMode ? selectedVertices[0] ?? '' : '')}
          localBody={orientation === 'Local' ? selected : undefined} begin={beginGizmo} move={moveGizmo} finish={finishGizmo} />}
      {item && <ItemPanel selected={renderedSelection} propertyInView={propertyInView} editMode={editMode}
        vertices={selectedVertices} local={itemLocal} onSpace={setItemLocal} onSetTransform={setTransform}
        onSetDimension={!editMode ? setDimension : undefined} dimensionsLocked={Boolean(menu || vertexMove || adjustment)} />}
      {adjustment && guide && <div className="viewport-scale-guide" aria-hidden="true" style={{
        left: guide.center.x, top: guide.center.y,
        width: Math.hypot(guide.pointer.x - guide.center.x, guide.pointer.y - guide.center.y),
        rotate: `${Math.atan2(guide.pointer.y - guide.center.y, guide.pointer.x - guide.center.x)}rad`,
      }} />}
      {menu && <div className={menu === 'snap' ? 'viewport-popup viewport-snap-popup' : 'viewport-popup'} ref={popupRef}>
        {menu === 'add' ? <>
          {!editMode && <div className="viewport-popup-panel">
            <strong>Add</strong>
            <button type="button" className={meshOpen ? 'viewport-popup-active' : undefined} aria-expanded={meshOpen}
              onPointerEnter={() => setMeshOpen(true)} onClick={() => setMeshOpen(true)}>
              <Box size={14} aria-hidden="true" /> Mesh <ChevronRight size={13} aria-hidden="true" />
            </button>
            {['Curve', 'Surface', 'Text', 'Empty', 'Light', 'Camera'].map(label =>
              <button type="button" key={label} disabled>{label}</button>)}
          </div>}
          {meshOpen && <div className="viewport-popup-panel">
            <strong>Mesh</strong>
            {shapes.map(shape => <button type="button" key={shape} onClick={() => apply(shape)}>
              <Box size={14} aria-hidden="true" />{shape}
            </button>)}
          </div>}
        </> : menu === 'mode' ? <div className="viewport-popup-panel">
          {([false, true] as const).map(edit => <button type="button" key={String(edit)} disabled={edit && !selected}
            className={editMode === edit ? 'viewport-popup-active' : undefined}
            onClick={() => { if (editMode !== edit) toggleEditMode(); closeMenu() }}>
            {edit ? 'Edit Mode' : 'Object Mode'}
          </button>)}
        </div> : menu === 'view' || menu === 'viewpoint' ? <>
          <div className="viewport-popup-panel">
            <button type="button" aria-pressed={toolbar} onClick={() => { setToolbar(!toolbar); closeMenu() }}>Toolbar <kbd>T</kbd></button>
            <button type="button" aria-pressed={item} onClick={() => { closeMenu(); perform('item') }}>Sidebar <kbd>N</kbd></button>
            <button type="button" disabled={!selected} onClick={() => { closeMenu(); perform('frame') }}>Frame Selected <kbd>Numpad .</kbd></button>
            <button type="button" onClick={() => { closeMenu(); perform('home') }}>Frame All <kbd>Home</kbd></button>
            <button type="button" onClick={() => { closeMenu(); perform('projection') }}>Perspective/Orthographic <kbd>Numpad 5</kbd></button>
            <button type="button" aria-expanded={menu === 'viewpoint'} onClick={() => setMenu('viewpoint')}>
              Viewpoint <ChevronRight size={13} aria-hidden="true" />
            </button>
          </div>
          {menu === 'viewpoint' && <div className="viewport-popup-panel">
            {viewpointsForMenu.map(([direction, title, shortcut]) => <button type="button" key={direction}
              onClick={() => { closeMenu(); navigateTo(direction) }}>{title} <kbd>{shortcut}</kbd></button>)}
          </div>}
        </> : menu === 'pivot' ? <div className="viewport-popup-panel">
          <strong>Transform Pivot Point</strong>
          {pivotOptions.map(value => <button key={value} type="button" aria-pressed={pivot === value}
            onClick={() => { setPivot(value); closeMenu() }}>{value}</button>)}
        </div> : menu === 'select' ? <div className="viewport-popup-panel">
          <strong>Select</strong>
          <button type="button" onClick={() => { closeMenu(); perform('all') }}>All <kbd>A</kbd></button>
          <button type="button" onClick={() => {
            closeMenu()
            if (!deselectRequiresShortcut) perform('none')
            else setStatus('W tym ćwiczeniu odznacz obiekty skrótem klawiaturowym.')
          }}>None <kbd>Alt + A</kbd></button>
          <button type="button" onClick={() => { closeMenu(); invertSelection() }}>Invert <kbd>Ctrl + I</kbd></button>
          <button type="button" disabled={editMode && !selected}
            onClick={() => { closeMenu(); setBoxSelectArmed(true) }}>Box Select <kbd>B</kbd></button>
        </div> : menu === 'orientation' ? <div className="viewport-popup-panel">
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
        </div> : sceneMenuOpen || contextMenuOpen ? <>
          <div className="viewport-popup-panel">
            <strong>{sceneMenuOpen ? sceneMenuLabel : 'Menu kontekstowe'}</strong>
            {sceneMenuOpen && <button type="button" disabled={!canTransform} aria-expanded={menu === 'transform'}
              onClick={() => setMenu('transform')}>Transform <ChevronRight size={13} aria-hidden="true" /></button>}
            {!editMode && <button type="button" disabled={!selected} aria-expanded={originSubmenuOpen}
              onClick={() => setMenu(sceneMenuOpen ? 'set-origin' : 'context-origin')}>Set Origin <ChevronRight size={13} aria-hidden="true" /></button>}
            {!editMode && sceneMenuOpen && <button type="button" disabled={!selected} aria-expanded={menu === 'clear'}
              onClick={() => setMenu('clear')}>Clear <ChevronRight size={13} aria-hidden="true" /></button>}
            {!editMode && <button type="button" disabled={!selected} onClick={startDuplicate}>Duplicate Objects <kbd>Shift + D</kbd></button>}
            {sceneMenuOpen && <button type="button" disabled={!canTransform} onClick={() => useMenu('delete')}>Delete <kbd>X</kbd></button>}
            {contextMenuOpen && <>
              <button type="button" disabled={!selected} onClick={() => useMenu('rename')}>Rename <kbd>F2</kbd></button>
              <button type="button" disabled={!selected} onClick={() => useMenu('delete')}>Delete <kbd>X</kbd></button>
            </>}
          </div>
          {menu === 'transform' && <div className="viewport-popup-panel">
            <strong>Transform</strong>
            {transformOptions.map(([command, title, shortcut]) => <button key={command} type="button"
              onClick={() => applyTransformCommand(command)}>{title} <kbd>{shortcut}</kbd></button>)}
          </div>}
          {originSubmenuOpen && <div className="viewport-popup-panel">
            <strong>Set Origin</strong>
            {originOptions.map(([command, title]) => <button key={command} type="button" onClick={() => applyOriginCommand(command)}>{title}</button>)}
          </div>}
          {menu === 'clear' && <div className="viewport-popup-panel">
            <strong>Clear</strong>
            {clearOptions.map(([command, title, shortcut]) => <button key={command} type="button"
              onClick={() => applyObjectCommand(command)}>{title} <kbd>{shortcut}</kbd></button>)}
          </div>}
        </> : menu === 'search' ? <div className="viewport-popup-panel viewport-search">
          <input aria-label="Wyszukaj polecenie" placeholder="Search" value={input} onChange={event => setInput(event.target.value)} autoFocus />
          {matchingCommands.map(([command, title]) => <button key={command} type="button" disabled={!selected}
            onClick={() => applySearchCommand(command)}>{title}</button>)}
          {!matchingCommands.length && <span className="viewport-search-empty">Brak poleceń</span>}
        </div> : menu === 'delete' ? <div className="viewport-popup-panel viewport-delete">
          <strong>Delete</strong>
          {editMode ? meshSelectionModes.map((mode, index) => <button type="button" key={mode}
            onClick={() => apply(undefined, mode)}>{['Vertices', 'Edges', 'Faces'][index]}</button>)
            : <button type="button" onClick={() => apply()}>Delete <kbd>Enter</kbd></button>}
        </div> : <div className="viewport-popup-panel viewport-rename">
          <label>Object Name<input aria-label="Nazwa obiektu" value={input} onChange={event => setInput(event.target.value)} autoFocus /></label>
        </div>}
      </div>}
    </div>
    <div className="viewport-exercise-controls">
      <button className="viewport-reset" type="button" onClick={onReset} aria-label="Przywróć scenę">
        <RotateCcw size={13} aria-hidden="true" /> Przywróć scenę
      </button>
    </div>
    {status && <p className="practice-status" role="status">{status}</p>}
  </div>
  </SimulatorWorkspace>
}
