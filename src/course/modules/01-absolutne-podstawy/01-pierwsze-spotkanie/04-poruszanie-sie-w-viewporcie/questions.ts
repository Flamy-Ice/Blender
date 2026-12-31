import type { CourseTopic } from '../../../../types'
import { choice } from '../../../../question-authoring'
import { scene } from '../viewport-actions'

const topic: CourseTopic = { number: 4, title: 'Poruszanie się w Viewporcie', questions: [
  choice(1, 'view-pan-orbit', 'Kostka jest za blisko lewej krawędzi Viewportu. Jak przesuniesz kadr, zachowując kąt widzenia i skalę obiektu?', [
    'Przeciągnę z Shift i środkowym przyciskiem myszy', 'Przeciągnę ze środkowym przyciskiem myszy',
    'Przewinę kółko myszy', 'Przesunę kostkę poleceniem G',
  ], 'Shift z przeciągnięciem środkowym przyciskiem przesuwa sam kadr. Przeciągnięcie bez Shift obraca widok.'),
  choice(1, 'view-frame-selection', 'Chcesz dopasować kadr tylko do zaznaczonej bryły. Które polecenie wybierzesz?', [
    'Frame Selected', 'Frame All', 'View Front', 'Perspective/Orthographic',
  ], 'Frame Selected kadruje zaznaczenie. Frame All obejmuje wszystkie obiekty w scenie.'),
  ...(['orbit', 'zoom', 'pan', 'front', 'right', 'top', 'projection', 'home', 'frame'] as const).map(action => scene(4, action)),
] }

export default topic
