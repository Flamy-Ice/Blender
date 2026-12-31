import { precisionTask, type SceneGoal } from './goals'
import type { Body } from '../scene/model'
import { meshSelectionModes, type GeometrySnapTarget, type MeshSelectionMode, type TransformProperty } from '../scene/types'
import { defaultView } from '../scene/camera'
import { moveMeshPoint, rotateBody, scaleBody } from '../commands/transforms'
import { moveBodyOrigin } from '../commands/origin'

const snapGoals: Partial<Record<SceneGoal, GeometrySnapTarget>> = {
  'snap-vertex': 'Vertex', 'snap-edge': 'Edge', 'snap-face': 'Face',
}

export function exerciseScenario(goal: SceneGoal) {
  const precision = precisionTask(goal)
  const geometrySnapExercise = snapGoals[goal]
  const duplicateExercise = goal === 'duplicate-z'
  const clearProperty = goal.startsWith('clear-') ? goal.slice(6) as TransformProperty : undefined
  const propertyInView: TransformProperty | 'dimensions' | undefined =
    goal === 'set-dimension-y' || goal === 'set-metric-width' || goal === 'scale-to-width'
    ? 'dimensions' : goal === 'precision-move-x' ? 'location' : clearProperty
  const meshExercise = goal.startsWith('mesh-')
  const xRayExercise = goal.startsWith('xray-')
  const moveExercise = goal.startsWith('move-vertex-')
  const shortcutExercise = goal.startsWith('shortcut-')
  const grabExercise = goal.startsWith('shortcut-grab')
  const boxExercise = goal === 'xray-visible' || goal === 'xray-all'
  const initialEditMode = meshExercise || boxExercise || moveExercise || goal === 'enter-object-mode' ||
    (shortcutExercise && goal !== 'shortcut-tab')
  const startView = () => {
    if (goal === 'precision-move-x') return { ...defaultView, x: 4 }
    if (goal === 'rotate-at-origin' || goal === 'move-local-x' || goal === 'scale-local-x') return { ...defaultView, elevation: 0.66 }
    if (geometrySnapExercise) return { ...defaultView, elevation: 0.58 }
    if (duplicateExercise) return { ...defaultView, y: 0.3, distance: 7 }
    if (moveExercise || shortcutExercise) return { ...defaultView, y: 1, distance: 8.5 }
    if (xRayExercise) return { ...defaultView, y: 1, distance: 6.7 }
    if (goal === 'home') return { ...defaultView, x: -3, distance: 5 }
    return defaultView
  }
  const label = (editMode: boolean) => {
    if (geometrySnapExercise) return 'Scena z dwiema kostkami do ćwiczenia przyciągania'
    if (duplicateExercise) return 'Scena z płytą'
    if (goal === 'rotate-at-origin') return 'Scena z drzwiami i punktem Origin przy zawiasie'
    if (precision || propertyInView || goal === 'snap-increment' || goal.startsWith('origin-') ||
      goal === 'geometry-to-origin' || xRayExercise || moveExercise) return 'Scena z kostką'
    if (editMode) return 'Scena z siatką zaznaczonej bryły'
    return 'Scena z kostką i stożkiem'
  }
  return {
    precision, geometrySnapExercise, duplicateExercise, propertyInView, moveExercise, grabExercise, boxExercise, label,
    start: () => ({
      bodies: initialBodies(goal), view: startView(),
      cursor: (goal === 'reset' || goal === 'origin-to-cursor' ? [2, 1] : [0, 0]) as [number, number],
      editMode: initialEditMode,
      selectionMode: (goal === 'mesh-vertex' || goal === 'shortcut-select-vertex' ? 'edge' : 'vertex') as MeshSelectionMode,
      history: goal === 'undo' ? [initialBodies('scale')] : [],
    }),
  }
}

const prepared = new Set<SceneGoal>([
  'delete', 'rename', 'scale', 'frame', 'none', 'undo', 'confirm', 'cancel', 'item',
  'enter-edit-mode', 'enter-object-mode', 'edit-mode',
  ...meshSelectionModes.map((mode): SceneGoal => `mesh-${mode}`),
])

export function initialBodies(action: SceneGoal): Body[] {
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
