import type { CourseTopic } from '../../../../types'
import { choice } from '../../../../question-authoring'
import type { Question } from '../../../../../quiz/question'

const topic: CourseTopic = { number: 5, title: 'Zmiana kształtu siatki', questions: [
  choice(2, 'vertex-z-offset', 'W Edit Mode wierzchołek ma Z = 2. Używasz G, Z, −1 i zatwierdzasz ruch. Jakie Z ma wierzchołek po tej operacji w orientacji Global?', [
    '1', '−1', '2', '3',
  ], 'Po G wpisujesz przesunięcie względem początkowej pozycji. Od Z = 2 odejmujesz 1 jednostkę.'),
  ...(['X', 'Y', 'Z'] as const).map((axis): Question => ({
    id: `l02-move-vertex-${axis.toLowerCase()}`, kind: 'scene', action: `move-vertex-${axis}`,
    prompt: `Przesuń dowolny wierzchołek wzdłuż osi ${axis}.`,
    explanation: `Zaznacz wierzchołek, naciśnij G, a następnie ${axis}. Przesuń mysz lub wpisz odległość i zatwierdź Enterem.`,
  })),
  {
    id: 'l02-move-vertex-x-2', kind: 'scene', action: 'move-vertex-X-2',
    prompt: 'Przesuń dowolny wierzchołek o 2 jednostki wzdłuż osi X.',
    explanation: 'Zaznacz wierzchołek i użyj kolejno G, X, 2 i Enter. Odległość 2 jednostek można odłożyć w dowolnym kierunku na osi X.',
  },
] }

export default topic
