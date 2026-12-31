import type { CourseTopic } from '../../../../types'
import { choice, questionBase } from '../../../../question-authoring'
import { scene } from '../viewport-actions'

const topic: CourseTopic = { number: 5, title: 'Obiekty i podstawowe operacje', questions: [
  choice(1, 'primitives', 'Czym są Mesh Primitives?', ['Gotowymi podstawowymi bryłami siatkowymi', 'Trybami cieniowania sceny', 'Rodzajami oświetlenia', 'Wstępnie zapisanymi animacjami']),
  { ...questionBase(1, 'match-primitives', 'Dopasuj nazwy do sześciu brył.',
    'Plane jest płaszczyzną, Cube sześcianem, UV Sphere kulą z pierścieniami, Cylinder walcem, Cone stożkiem, a Icosphere kulą z trójkątnymi ścianami.'), kind: 'match' },
  ...(['select', 'add', 'delete', 'rename', 'scale'] as const).map(action => scene(5, action)),
] }

export default topic
