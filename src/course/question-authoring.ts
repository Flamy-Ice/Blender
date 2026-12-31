import type { Option, Question, QuestionBase } from '../quiz/question'
import type { SceneGoal } from '../simulator/exercises/goals'

export function questionBase(lesson: number, id: string, prompt: string, explanation: string): QuestionBase {
  return { id: `l${String(lesson).padStart(2, '0')}-${id}`, prompt, explanation }
}

export function choice(lesson: number, id: string, prompt: string, options: Option[], explanation?: string): Question {
  return { ...questionBase(lesson, id, prompt, explanation ?? String(options[0])), kind: 'choice', options, answer: 0 }
}

export function sceneQuestion(lesson: number, action: SceneGoal, prompt: string, explanation: string): Question {
  return { ...questionBase(lesson, action, prompt, explanation), kind: 'scene', action }
}
