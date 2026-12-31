import type { Option, Question } from '../quiz/question'
import { lessonsByNumber } from './catalog'

function normalize(text: string) {
  return text.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('pl')
}

function optionKey(option: Option) {
  if (typeof option === 'string') return JSON.stringify(normalize(option))
  return JSON.stringify('targets' in option ? option.targets : option)
}

function questionKey(question: Question) {
  const prompt = normalize(question.prompt)
  switch (question.kind) {
    case 'choice': return JSON.stringify(['choice', prompt, optionKey(question.options[question.answer]), question.options.map(optionKey).sort()])
    case 'scene': return JSON.stringify(['scene', question.action, question.numericScale, prompt])
    case 'region': return `region:${question.target}`
    case 'match': return 'match:primitives'
  }
}

export function deduplicateQuestions(questions: readonly Question[]): Question[] {
  const ids = new Set(questions.map(question => question.id))
  const seenIds = new Set<string>()
  const seenQuestions = new Set<string>()
  return questions.filter(question => {
    if (question.repeatOf && ids.has(question.repeatOf)) return false
    const key = questionKey(question)
    if (seenIds.has(question.id) || seenQuestions.has(key)) return false
    seenIds.add(question.id)
    seenQuestions.add(key)
    return true
  })
}

export function wholeLessonQuestions(lesson: number): Question[] {
  return deduplicateQuestions(lessonsByNumber.get(lesson)?.lesson.topics.flatMap(topic => topic.questions) ?? [])
}
