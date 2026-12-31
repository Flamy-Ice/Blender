import type { MeshSelectionMode, MoveAxis, OriginCommand, TransformOrientation, TransformProperty } from '../scene/types'

export type Action = 'orbit' | 'pan' | 'zoom' | 'select' | 'context' | 'front' | 'right' | 'top' | 'projection'
  | 'frame' | 'home' | 'add' | 'all' | 'none' | 'delete' | 'rename' | 'scale' | 'item'
  | 'reset' | 'undo' | 'save' | 'confirm' | 'cancel'

type SnapGoal = 'snap-increment' | 'snap-vertex' | 'snap-edge' | 'snap-face'
type PrecisionTask = {
  operation: 'move' | 'rotate' | 'scale'; axis: MoveAxis; exclude: boolean; value: number | null
  constraintOrientation?: TransformOrientation; headerOrientation?: TransformOrientation
}
export const precisionTasks = {
  'precision-move-x': { operation: 'move', axis: 'X', exclude: false, value: 2 },
  'precision-move-xy': { operation: 'move', axis: 'Z', exclude: true, value: null },
  'precision-rotate-z': { operation: 'rotate', axis: 'Z', exclude: false, value: -45 },
  'precision-scale-x': { operation: 'scale', axis: 'X', exclude: false, value: 0.5 },
  'precision-scale-xy': { operation: 'scale', axis: 'Z', exclude: true, value: 2 },
  'move-local-x': { operation: 'move', axis: 'X', exclude: false, value: 2, constraintOrientation: 'Local', headerOrientation: 'Global' },
  'scale-local-x': { operation: 'scale', axis: 'X', exclude: false, value: 1.5, constraintOrientation: 'Local', headerOrientation: 'Local' },
  'rotate-at-origin': { operation: 'rotate', axis: 'Z', exclude: false, value: 90 },
} as const satisfies Record<string, PrecisionTask>
type PrecisionGoal = keyof typeof precisionTasks
type ObjectPracticeGoal = PrecisionGoal | 'scale-to-width' | 'set-dimension-y' | 'set-metric-width'
  | SnapGoal | 'duplicate-z' | `clear-${TransformProperty}` | OriginCommand
export type SceneGoal = Action | 'enter-edit-mode' | 'enter-object-mode' | 'edit-mode' | `mesh-${MeshSelectionMode}`
  | 'xray-enable' | 'xray-visible' | 'xray-all'
  | `move-vertex-${MoveAxis}` | 'move-vertex-X-2'
  | 'shortcut-tab' | `shortcut-select-${MeshSelectionMode}` | 'shortcut-extend-selection'
  | 'shortcut-box-select' | 'shortcut-xray' | 'shortcut-grab' | `shortcut-grab-${MoveAxis}` | ObjectPracticeGoal

export function precisionTask(goal: SceneGoal): PrecisionTask | undefined {
  return Object.hasOwn(precisionTasks, goal) ? precisionTasks[goal as PrecisionGoal] : undefined
}
