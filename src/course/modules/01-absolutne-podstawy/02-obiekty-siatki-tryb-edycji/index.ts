import type { CourseLesson } from '../../../types'
import topic1 from './01-budowa-siatki-geometrycznej/questions'
import topic2 from './02-object-mode-i-edit-mode/questions'
import topic3 from './03-zaznaczanie-elementow-siatki/questions'
import topic4 from './04-x-ray-zaznaczanie-przez-geometrie/questions'
import topic5 from './05-zmiana-ksztaltu-siatki/questions'
import topic6 from './06-skroty/questions'

const lesson: CourseLesson = {
  number: 2,
  title: "Obiekty, siatki i tryb edycji",
  topics: [topic1, topic2, topic3, topic4, topic5, topic6],
}

export default lesson
