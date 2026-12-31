import type { CourseTopic } from '../../../../types'
import { choice } from '../../../../question-authoring'
import type { Question } from '../../../../../quiz/question'
import { meshSelectionModes, type MeshSelectionMode, type MoveAxis } from '../../../../../simulator/scene/types'

type ShortcutAction = 'tab' | `select-${MeshSelectionMode}` | 'extend-selection' | 'box-select'
  | 'xray' | 'grab' | `grab-${MoveAxis}`

const mainQuestions: Partial<Record<ShortcutAction, string>> = {
  tab: 'l02-enter-edit-mode', 'select-vertex': 'l02-mesh-vertex', 'select-edge': 'l02-mesh-edge', 'select-face': 'l02-mesh-face',
  xray: 'l02-xray-enable', 'grab-X': 'l02-move-vertex-x', 'grab-Y': 'l02-move-vertex-y', 'grab-Z': 'l02-move-vertex-z',
}

function shortcutExercise(action: ShortcutAction, prompt: string, explanation: string): Question {
  return {
    id: `l02-shortcut-${action.toLowerCase()}`, kind: 'scene',
    action: `shortcut-${action}`, prompt, explanation, repeatOf: mainQuestions[action],
  }
}

const topic: CourseTopic = { number: 6, title: 'Skróty', questions: [
  choice(2, 'shortcut-add-vertex', 'W trybie Vertex Select masz już jeden zaznaczony wierzchołek. Jak dołączysz drugi, pozostawiając pierwszy zaznaczony?', [
    'Shift + kliknięcie lewym przyciskiem', 'Kliknięcie lewym przyciskiem bez modyfikatora',
    'Alt + kliknięcie lewym przyciskiem', 'Kliknięcie prawym przyciskiem bez modyfikatora',
  ], 'Shift z lewym przyciskiem dodaje do zaznaczenia wierzchołek, który wcześniej był niezaznaczony.'),
  shortcutExercise('tab', 'Przejdź do Edit Mode skrótem klawiaturowym.',
    'Tab przełącza między Object Mode a Edit Mode.'),
  ...meshSelectionModes.map((mode, index) => {
    const label = { vertex: 'Vertex Select', edge: 'Edge Select', face: 'Face Select' }[mode]
    return shortcutExercise(`select-${mode}`, `Włącz ${label} skrótem klawiaturowym.`,
      `${index + 1} w górnym rzędzie klawiatury włącza ${label}.`)
  }),
  shortcutExercise('extend-selection', 'Zaznacz wierzchołek, a potem dodaj drugi do zaznaczenia skrótem z myszą.',
    'Kliknij pierwszy wierzchołek, a potem przytrzymaj Shift i kliknij drugi lewym przyciskiem myszy (LMB).'),
  shortcutExercise('box-select', 'Uruchom Box Select skrótem klawiaturowym i zaznacz ramką wierzchołki.',
    'Naciśnij B i przeciągnij ramkę lewym przyciskiem myszy nad wierzchołkami.'),
  shortcutExercise('xray', 'Włącz X-Ray skrótem klawiaturowym.',
    'Alt + Z włącza i wyłącza X-Ray.'),
  shortcutExercise('grab', 'Przesuń wierzchołek swobodnie za pomocą skrótu klawiaturowego.',
    'Zaznacz wierzchołek, naciśnij G, porusz myszą i zatwierdź Enterem lub kliknięciem.'),
  ...(['X', 'Y', 'Z'] as const).map(axis => shortcutExercise(`grab-${axis}`,
    `Przesuń wierzchołek wzdłuż osi ${axis} za pomocą skrótów klawiaturowych.`,
    `Zaznacz wierzchołek, naciśnij G, następnie ${axis}, i zatwierdź przesunięcie.`)),
] }

export default topic
