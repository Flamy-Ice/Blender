import type { CourseTopic } from '../../../../types'
import { choice } from '../../../../question-authoring'

const topic: CourseTopic = { number: 4, title: 'X-Ray — zaznaczanie przez geometrię', questions: [
  choice(2, 'xray-box-depth', 'W Edit Mode obejmujesz całą kostkę ramką w trybie Vertex Select. Co zmienia włączenie X-Ray przed zaznaczeniem?', [
    'Ramka może objąć punkty zasłonięte przez ściany', 'Ramka przełącza zaznaczanie na ściany',
    'Ramka wybiera punkty tylko na obrysie kostki', 'Ramka zachowuje tylko wcześniej zaznaczone punkty',
  ], 'X-Ray pozwala objąć zaznaczeniem także elementy zasłonięte przez geometrię. Tryb wyboru wierzchołków pozostaje aktywny.'),
  {
    id: 'l02-xray-enable', kind: 'scene', action: 'xray-enable',
    prompt: 'Włącz X-Ray w Edit Mode.',
    explanation: 'Tab przełącza między Object Mode a Edit Mode, a Alt + Z włącza lub wyłącza X-Ray. Kolejność przełączeń jest dowolna.',
  },
  {
    id: 'l02-xray-visible', kind: 'scene', action: 'xray-visible',
    prompt: 'Zaznacz widoczne wierzchołki kostki. Przytrzymaj lewy przycisk myszy i przeciągnij kursor tak, by objąć całą kostkę.',
    explanation: 'Gdy X-Ray jest wyłączony, ramka zaznaczania obejmuje tylko wierzchołki widoczne z bieżącego ujęcia.',
  },
  {
    id: 'l02-xray-all', kind: 'scene', action: 'xray-all',
    prompt: 'Zaznacz wszystkie wierzchołki kostki. Przytrzymaj lewy przycisk myszy i przeciągnij kursor tak, by objąć całą kostkę.',
    explanation: 'W trybie X-Ray ramka obejmuje wszystkie osiem wierzchołków, także te za powierzchnią kostki.',
  },
] }

export default topic
