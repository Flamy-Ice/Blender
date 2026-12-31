import type { Question } from './question'

export function shuffle<T>(values: readonly T[]): T[] {
  const copy = [...values]
  for (let index = copy.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1))
    ;[copy[index], copy[swap]] = [copy[swap], copy[index]]
  }
  return copy
}

function randomizeChoices(question: Question): Question {
  if (question.kind !== 'choice') return question
  const correct = question.options[question.answer]
  const options = shuffle(question.options)
  return { ...question, options, answer: options.indexOf(correct) }
}

export function randomizeSession(items: readonly Question[]): Question[] {
  const theory = items.filter(question => question.kind === 'choice')
  const visual = items.filter(question => question.kind === 'region' || question.kind === 'match')
  const simulation = items.filter(question => question.kind === 'scene')
  return [
    ...shuffle(theory).map(randomizeChoices),
    ...shuffle(visual),
    ...shuffle(simulation),
  ]
}
