import type { CourseTopic } from '../../../../types'
import { choice } from '../../../../question-authoring'
import { scene } from '../viewport-actions'

const topic: CourseTopic = { number: 6, title: 'Panel Item i transformacje', questions: [
  scene(6, 'item'),
  { ...choice(1, 'item-location', 'Czym jest Location w panelu Item?', ['Położeniem obiektu', 'Obrotem obiektu', 'Skalą obiektu', 'Wymiarami obiektu']),
    repeatOf: 'l01-location' },
  choice(1, 'item-rotation', 'Czym jest Rotation w panelu Item?', ['Obrotem obiektu', 'Położeniem obiektu', 'Skalą obiektu', 'Wymiarami obiektu']),
  choice(1, 'item-scale', 'Czym jest Scale w panelu Item?', ['Mnożnikiem skali obiektu na każdej osi', 'Położeniem środka obiektu', 'Kątem obrotu obiektu', 'Rozmiarem obiektu w jednostkach sceny']),
  choice(1, 'item-dimensions', 'Czym są Dimensions w panelu Item?', ['Wymiarami obiektu w jednostkach sceny', 'Mnożnikami skali', 'Współrzędnymi położenia', 'Kątami obrotu']),
] }

export default topic
