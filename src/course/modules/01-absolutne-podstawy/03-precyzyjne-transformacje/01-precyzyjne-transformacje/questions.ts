import type { CourseTopic } from '../../../../types'
import { choice, sceneQuestion } from '../../../../question-authoring'

const topic: CourseTopic = { number: 1, title: 'Precyzyjne transformacje', questions: [
  choice(3, 'absolute-location', 'Chcesz ustawić Location X dokładnie na 2. Gdzie wpiszesz tę wartość?', [
    'W polu X sekcji Location w panelu Item', 'Po naciśnięciu G, a potem X',
    'W polu X sekcji Scale', 'W polu X sekcji Rotation',
  ], 'W polu Location wpisujesz współrzędną docelową. Wartość wpisana po G i X określa przesunięcie względem bieżącej pozycji.'),
  choice(3, 'view-rotation', 'Wokół której osi obraca się obiekt po naciśnięciu R, zanim wybierzesz X, Y lub Z?', [
    'Wokół osi widoku', 'Wokół globalnej osi X', 'Wokół globalnej osi Y', 'Wokół globalnej osi Z',
  ], 'R rozpoczyna obrót wokół osi widoku. Naciśnięcie X, Y lub Z ogranicza obrót do wybranej osi.'),
  choice(3, 'plane-constraint', 'Co robi Shift + Z podczas przesuwania lub skalowania w orientacji Global?', [
    'Ogranicza transformację do płaszczyzny XY', 'Ogranicza transformację do osi Z',
    'Ogranicza transformację do płaszczyzny XZ', 'Przywraca transformację we wszystkich trzech osiach',
  ], 'Shift + Z wyklucza oś Z. Transformacja działa wtedy wzdłuż X i Y.'),
  sceneQuestion(3, 'precision-move-x', 'Przesuń kostkę o 2 jednostki w dodatnim kierunku osi X. Wpisz odległość cyframi.',
    'Naciśnij G, X, 2 i Enter. Przesunięcie o 2 z pozycji startowej X = 3 daje X = 5.'),
  sceneQuestion(3, 'precision-rotate-z', 'Obróć kostkę o −45° wokół osi Z. Wpisz kąt cyframi.',
    'Naciśnij R, Z, wpisz −45 i zatwierdź Enterem. Znak minus odwraca kierunek obrotu.'),
  sceneQuestion(3, 'precision-scale-x', 'Zmniejsz kostkę o połowę tylko wzdłuż osi X. Wpisz mnożnik cyframi.',
    'Naciśnij S, X, wpisz 0,5 lub 0.5 i zatwierdź Enterem. Rozmiary wzdłuż Y i Z pozostają takie same.'),
  sceneQuestion(3, 'precision-move-xy', 'Przesuń kostkę myszą w płaszczyźnie XY. Wyklucz oś Z za pomocą skrótu.',
    'Naciśnij G, potem Shift + Z, przesuń mysz i zatwierdź. Po wykluczeniu osi Z wysokość kostki się nie zmienia.'),
  sceneQuestion(3, 'precision-scale-xy', 'Zwiększ kostkę dwukrotnie wzdłuż X i Y. Wyklucz oś Z i wpisz mnożnik cyframi.',
    'Naciśnij S, potem Shift + Z, wpisz 2 i zatwierdź Enterem. Skala na osi Z pozostaje taka sama.'),
] }

export default topic
