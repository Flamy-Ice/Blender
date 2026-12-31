import type { CourseTopic } from '../../../../types'
import { choice } from '../../../../question-authoring'
import { meshSelectionModes } from '../../../../../simulator/scene/types'

const topic: CourseTopic = { number: 3, title: 'Zaznaczanie elementów siatki', questions: [
  choice(2, 'select-face-purpose', 'Chcesz zaznaczyć całą górną powierzchnię kostki jednym kliknięciem wewnątrz niej. Który tryb zaznaczania wybierzesz?', [
    'Face Select', 'Edge Select', 'Vertex Select', 'Zaznaczanie w Object Mode',
  ], 'Face Select pozwala wskazać pojedynczą ścianę. W Object Mode kliknięcie zaznaczyłoby całą kostkę.'),
  ...meshSelectionModes.map((mode, index) => {
    const { name, elements } = {
      vertex: { name: 'Vertex Select', elements: 'wierzchołków' },
      edge: { name: 'Edge Select', elements: 'krawędzi' },
      face: { name: 'Face Select', elements: 'ścian' },
    }[mode]
    return {
      id: `l02-mesh-${mode}`, kind: 'scene' as const, action: `mesh-${mode}` as const,
      prompt: `Włącz ${name} w Edit Mode.`,
      explanation: `W Edit Mode klawisz ${index + 1} w górnym rzędzie klawiatury włącza zaznaczanie ${elements}. Możesz też kliknąć ikonę ${name} na pasku widoku.`,
    }
  }),
] }

export default topic
