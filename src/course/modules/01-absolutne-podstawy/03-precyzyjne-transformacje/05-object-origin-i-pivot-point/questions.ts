import type { CourseTopic } from '../../../../types'
import { choice, sceneQuestion } from '../../../../question-authoring'

const topic: CourseTopic = { number: 5, title: 'Object Origin i Pivot Point', questions: [
  choice(3, 'origin-location', 'Pomarańczowa kropka zaznaczonego obiektu leży poza jego bryłą. Czyje współrzędne pokazuje Location?', [
    'Punktu Origin, czyli tej kropki', 'Środka geometrii obiektu', 'Kursora 3D', 'Środka widoku 3D',
  ], 'Location opisuje położenie Origin. W Object Mode, przy jednym zaznaczonym obiekcie i Median Point, obrót i skala odbywają się wokół tego punktu.'),
  choice(3, 'geometry-to-origin', 'Chcesz przesunąć całą bryłę tak, by jej środek znalazł się w obecnym punkcie Origin. Które polecenie wybierzesz?', [
    'Geometry to Origin', 'Origin to Geometry', 'Origin to 3D Cursor', 'Clear Location',
  ], 'Geometry to Origin przesuwa siatkę do punktu Origin. Origin to Geometry przesuwa sam punkt Origin do środka siatki.'),
  sceneQuestion(3, 'origin-to-cursor', 'Przenieś punkt Origin zaznaczonej bryły do kursora 3D. Zachowaj położenie bryły.',
    'W menu Object lub w menu pod prawym przyciskiem myszy wybierz Set Origin → Origin to 3D Cursor. Polecenie znajdziesz też przez F3. Pomarańczowa kropka przesunie się do kursora, a bryła pozostanie w miejscu.'),
  sceneQuestion(3, 'rotate-at-origin', 'Otwórz drzwi, obracając je o 90° wokół osi Z. Ich punkt Origin jest przy zawiasie.',
    'Naciśnij R, Z, wpisz 90 i zatwierdź Enterem. Przy jednym zaznaczonym obiekcie i Median Point zawias zostaje w miejscu, a geometria obraca się wokół niego.'),
] }

export default topic
