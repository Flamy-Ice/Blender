import type { CourseTopic } from '../../../../types'
import { choice, sceneQuestion } from '../../../../question-authoring'

const topic: CourseTopic = { number: 3, title: 'Resetowanie transformacji', questions: [
  choice(3, 'clear-versus-undo', 'Zmieniasz kształt kostki w Edit Mode, a potem przesuwasz ją w Object Mode. Co zrobi Alt + G?', [
    'Ustawi Location na (0, 0, 0) i zachowa zmieniony kształt', 'Przywróci pozycję kostki sprzed ostatniego przesunięcia',
    'Przywróci pierwotny kształt kostki', 'Ustawi Location, Rotation i Scale na wartości domyślne',
  ], 'Alt + G ustawia Location na (0, 0, 0). Reset dotyczy położenia obiektu, więc zmiany w siatce z Edit Mode pozostają widoczne.'),
  sceneQuestion(3, 'clear-location', 'Przywróć kostkę do początku układu współrzędnych skrótem resetującym Location.',
    'Alt + G ustawia Location na (0, 0, 0). Wyciągnięty wierzchołek kostki pozostaje na swoim miejscu względem siatki.'),
  sceneQuestion(3, 'clear-rotation', 'Wyzeruj obrót zaznaczonej kostki skrótem klawiaturowym.',
    'Alt + R ustawia Rotation na (0°, 0°, 0°). Położenie i skala obiektu się nie zmieniają.'),
  sceneQuestion(3, 'clear-scale', 'Przywróć skalę zaznaczonej kostki do 1 na każdej osi. Użyj skrótu klawiaturowego.',
    'Alt + S ustawia Scale na (1, 1, 1) w Object Mode. Położenie i obrót obiektu się nie zmieniają.'),
] }

export default topic
