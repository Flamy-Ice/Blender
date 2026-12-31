import type { Question } from '../quiz/question'

export type CourseTopic = { number: number; title: string; questions: Question[] }
export type CourseLesson = { number: number; title: string; topics: CourseTopic[] }
export type CourseModule = { title: string; lessons: CourseLesson[] }
