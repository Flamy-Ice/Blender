import module1 from './modules/01-absolutne-podstawy'
import module2 from './modules/02-modelowanie-otoczenia'
import module3 from './modules/03-uv-materialy-swiatlo'
import module4 from './modules/04-assety-do-gier'
import module5 from './modules/05-sculpting-retopologia-postacie'
import module6 from './modules/06-rigging-animacja'
import module7 from './modules/07-animacja-symulacje-geometry-nodes'
import module8 from './modules/08-style-rendering'
import module9 from './modules/09-projekt-koncowy'

export const courseModules = [module1, module2, module3, module4, module5, module6, module7, module8, module9]

export const lessonsByNumber = new Map(courseModules.flatMap((module, moduleIndex) =>
  module.lessons.map(lesson => [lesson.number, { lesson, module, moduleIndex }] as const)))

export const questions = courseModules.flatMap(module => module.lessons.flatMap(lesson =>
  lesson.topics.flatMap(topic => topic.questions)))
