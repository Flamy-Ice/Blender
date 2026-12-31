import type { CourseTopic } from '../../../../types'
import { choice } from '../../../../question-authoring'

const topic: CourseTopic = { number: 2, title: 'Object Mode i Edit Mode', questions: [
  choice(2, 'mode-edit', 'Czym jest Edit Mode?', [
    'Trybem edycji elementów siatki', 'Trybem pracy z całymi obiektami', 'Trybem malowania tekstur', 'Trybem podglądu renderu',
  ], 'Edit Mode pozwala edytować wierzchołki, krawędzie i ściany zaznaczonego obiektu siatkowego.'),
  choice(2, 'mode-move', 'Jak działa polecenie G w Edit Mode?', [
    'Przesuwa zaznaczone elementy siatki', 'Przesuwa cały obiekt', 'Przesuwa kursor 3D', 'Przesuwa widok 3D',
  ], 'G przesuwa zaznaczoną geometrię w Edit Mode. W Object Mode G przesuwa zaznaczony obiekt w całości.'),
  choice(2, 'mode-scale', 'Jak działa skalowanie w Edit Mode?', [
    'Zmienia rozmiar zaznaczonej geometrii', 'Zmienia wartości Scale całego obiektu', 'Przybliża lub oddala widok 3D', 'Zmienia rozmiar siatki pomocniczej',
  ], 'W Edit Mode S skaluje zaznaczoną geometrię. Wartości Scale obiektu pozostają takie same.'),
  choice(2, 'mode-add', 'Co się stanie, gdy dodasz bryłę w Edit Mode?', [
    'Bryła staje się częścią edytowanej siatki', 'Bryła powstaje jako osobny obiekt', 'Bryła zastępuje całą edytowaną siatkę', 'Bryła zastępuje zaznaczone elementy siatki',
  ], 'Dodana bryła staje się częścią siatki edytowanego obiektu. W Object Mode powstałby osobny obiekt.'),
  choice(2, 'mode-delete', 'Jak działa usuwanie w Edit Mode?', [
    'Można usunąć wybrane elementy siatki', 'Zawsze usuwa cały obiekt', 'Zawsze usuwa całą siatkę', 'Ukrywa zaznaczone elementy siatki',
  ], 'Po naciśnięciu X możesz wybrać, które elementy siatki usunąć, np. zaznaczone ściany.'),
  {
    id: 'l02-enter-edit-mode', kind: 'scene', action: 'enter-edit-mode',
    prompt: 'Wejdź do Edit Mode.',
    explanation: 'Gdy obiekt siatkowy jest zaznaczony, Tab w widoku 3D przełącza go do Edit Mode.',
  },
  {
    id: 'l02-enter-object-mode', kind: 'scene', action: 'enter-object-mode',
    prompt: 'Wejdź do Object Mode.',
    explanation: 'Tab w widoku 3D przełącza z Edit Mode do Object Mode.',
  },
] }

export default topic
