import type { CourseLesson } from '../../../types'
import topic1 from './01-precyzyjne-transformacje/questions'
import topic2 from './02-zaleznosc-scale-i-dimensions/questions'
import topic3 from './03-resetowanie-transformacji/questions'
import topic4 from './04-global-i-local-orientacja-transformacji/questions'
import topic5 from './05-object-origin-i-pivot-point/questions'
import topic6 from './06-jednostki-i-rzeczywiste-wymiary/questions'
import topic7 from './07-snap-przyciaganie/questions'
import topic8 from './08-duplikowanie-i-rozmieszczanie-obiektow/questions'

const lesson: CourseLesson = {
  number: 3,
  title: "Transformacje i precyzyjne modelowanie",
  topics: [topic1, topic2, topic3, topic4, topic5, topic6, topic7, topic8],
}

export default lesson
