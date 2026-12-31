import type { CourseLesson } from '../../../types'
import topic1 from './01-przestrzen-3d-i-wspolrzedne/questions'
import topic2 from './02-podstawowe-pojecia/questions'
import topic3 from './03-interfejs-blendera/questions'
import topic4 from './04-poruszanie-sie-w-viewporcie/questions'
import topic5 from './05-obiekty-i-podstawowe-operacje/questions'
import topic6 from './06-panel-item-i-transformacje/questions'
import topic7 from './07-skroty/questions'

const lesson: CourseLesson = {
  number: 1,
  title: "Pierwsze spotkanie z Blenderem",
  topics: [topic1, topic2, topic3, topic4, topic5, topic6, topic7],
}

export default lesson
