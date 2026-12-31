import type { CourseTopic } from '../../../../types'
import { choice } from '../../../../question-authoring'
import { scene, actionText } from '../viewport-actions'
import type { Action } from '../../../../../simulator/exercises/goals'

const topic: CourseTopic = { number: 7, title: 'Skróty', questions: [
  choice(1, 'shortcut-select-none', 'W Object Mode zaznaczyłeś całą scenę skrótem A. Który skrót wyczyści to zaznaczenie?', [
    'Alt + A', 'Shift + A', 'Ctrl + I', 'A',
  ], 'Alt + A odznacza wszystko, Shift + A otwiera Add, a Ctrl + I odwraca stan zaznaczenia.'),
  ...(Object.keys(actionText) as Action[]).map(action => scene(7, action)),
] }

export default topic
