import type { CourseTopic } from '../../../../types'
import { choice, sceneQuestion } from '../../../../question-authoring'

const topic: CourseTopic = { number: 4, title: 'Global i Local — orientacja transformacji', questions: [
  choice(3, 'global-local-axes', 'Obracasz obiekt. Które osie zmieniają kierunek razem z nim?', [
    'Osie Local', 'Osie Global', 'Osie Global i Local', 'Żadna z tych osi',
  ], 'Osie Local obracają się z obiektem. Osie Global nadal wskazują kierunki układu współrzędnych sceny.'),
  sceneQuestion(3, 'move-local-x', 'Przesuń bryłę o 2 jednostki w dodatnim kierunku jej lokalnej osi X. Zostaw Global w nagłówku.',
    'W orientacji Global naciśnij G, X, jeszcze raz X, wpisz 2 i zatwierdź Enterem. Drugie X przełącza ograniczenie na lokalną oś bryły.'),
  sceneQuestion(3, 'scale-local-x', 'Wybierz Local w nagłówku widoku 3D. Zwiększ długość bryły wzdłuż jej osi X półtora raza.',
    'W menu orientacji wybierz Local. Naciśnij S, X, wpisz 1,5 lub 1.5 i zatwierdź Enterem. Skalowanie działa wzdłuż obróconej osi bryły.'),
] }

export default topic
