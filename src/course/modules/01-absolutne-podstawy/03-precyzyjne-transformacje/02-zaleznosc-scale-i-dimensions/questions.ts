import type { CourseTopic } from '../../../../types'
import { choice, sceneQuestion } from '../../../../question-authoring'

const topic: CourseTopic = { number: 2, title: 'Zależność Scale i Dimensions', questions: [
  choice(3, 'scale-versus-dimensions', 'Nowa kostka ma Scale X = 1. Jaki wymiar wzdłuż X pokazuje pole Dimensions?', [
    '2 jednostki', '1 jednostkę', '0 jednostek', '3 jednostki',
  ], 'Dimensions X pokazuje szerokość kostki. Scale X = 1 oznacza, że jej bazowa szerokość 2 jednostek jest pomnożona przez 1.'),
  choice(3, 'dimensions-after-scale', 'Skalujesz nową kostkę poleceniem S → Z → 0,1. Co pokażą pola Scale Z i Dimensions Z?', [
    'Scale Z = 0,1 i Dimensions Z = 0,2', 'Scale Z = 0,1 i Dimensions Z = 0,1',
    'Scale Z = 0,2 i Dimensions Z = 0,1', 'Scale Z = 1 i Dimensions Z = 0,2',
  ], 'Skala na osi Z wynosi 0,1. Bazowa wysokość kostki 2 jednostki pomnożona przez 0,1 daje 0,2 jednostki.'),
  sceneQuestion(3, 'scale-to-width', 'Kostka ma szerokość 6 jednostek. Przeskaluj ją wzdłuż osi X tak, by miała 9 jednostek szerokości.',
    'Podziel wymiar docelowy przez aktualny: 9 ÷ 6 = 1,5. Naciśnij S, X, wpisz 1,5 i zatwierdź Enterem.'),
  sceneQuestion(3, 'set-dimension-y', 'Wpisz 3,5 w polu Dimensions Y w panelu Item i zatwierdź Enterem.',
    'Bezpośrednio w Dimensions Y wpisujesz wymiar docelowy. Dla nowej kostki zmiana z 2 do 3,5 daje Scale Y = 1,75.'),
] }

export default topic
