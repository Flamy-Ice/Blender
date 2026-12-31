import type { CourseTopic } from '../../../../types'
import { choice } from '../../../../question-authoring'
import { scene } from '../viewport-actions'

const topic: CourseTopic = { number: 1, title: 'Przestrzeń 3D i współrzędne', questions: [
  choice(1, 'depth', 'Jaki trzeci wymiar dochodzi do szerokości i wysokości w przestrzeni 3D?', [
    'Głębokość', 'Szerokość', 'Wysokość', 'Przekątna',
  ], 'Dochodzi głębokość, czyli niezależny kierunek prostopadły do płaszczyzny 2D.'),
  choice(1, 'axis-colors', 'Jakie kolory mają osie X, Y i Z w Blenderze?', [
    ['red', 'green', 'blue'], ['blue', 'green', 'red'], ['green', 'blue', 'red'], ['red', 'blue', 'green'],
  ], 'X jest czerwona, Y zielona, a Z niebieska.'),
  choice(1, 'origin', 'Jakie współrzędne ma początek układu współrzędnych (World Origin)?', ['(0, 0, 0)', '(1, 1, 1)', '(0, 0, 1)', '(1, 0, 0)'], 'World Origin to początek układu współrzędnych: X = 0, Y = 0 i Z = 0.'),
  { ...scene(1, 'right'), prompt: 'Ustaw widok z prawej strony, aby obejrzeć scenę w płaszczyźnie YZ.',
    explanation: 'Naciśnij Numpad 3. Patrzysz wzdłuż osi X, więc w widoku z prawej widać płaszczyznę YZ.' },
] }

export default topic
