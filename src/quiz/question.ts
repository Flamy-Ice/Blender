import type { SceneGoal } from '../simulator/exercises/goals'
import type { GeometrySnapTarget } from '../simulator/scene/types'

export type Region = 'viewport' | 'outliner' | 'properties' | 'timeline' | 'workspaces'
export type Axes = readonly [string, string, string]
export type SnapTargetOption = { targets: readonly [GeometrySnapTarget, GeometrySnapTarget, GeometrySnapTarget] }
export type Option = string | Axes | SnapTargetOption
export type QuestionBase = { id: string; prompt: string; explanation: string; repeatOf?: string }

export type Question = QuestionBase & (
  | { kind: 'choice'; options: Option[]; answer: number }
  | { kind: 'region'; target: Region }
  | { kind: 'match' }
  | { kind: 'scene'; action: SceneGoal; numericScale?: number }
)
