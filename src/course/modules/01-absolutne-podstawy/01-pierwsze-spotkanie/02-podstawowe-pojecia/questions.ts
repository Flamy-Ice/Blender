import type { CourseTopic } from '../../../../types'
import { choice } from '../../../../question-authoring'
import { scene } from '../viewport-actions'

const topic: CourseTopic = { number: 2, title: 'Podstawowe pojęcia', questions: [
  choice(1, 'scene', 'Chcesz przechowywać w jednym projekcie dwa niezależne układy obiektów, każdy z własną kamerą i ustawieniami renderowania. Co utworzysz dla drugiego układu?', [
    'Scenę (Scene)', 'Kolekcję (Collection)', 'Obszar roboczy (Workspace)', 'Warstwę widoku (View Layer)',
  ], 'Scena może mieć własne obiekty, kamerę i ustawienia renderowania. Kolekcja grupuje obiekty w obrębie sceny.'),
  choice(1, 'object', 'Kostka i kamera są na liście w Outlinerze. Co mają ze sobą wspólnego?', [
    'Obie są obiektami z własnymi transformacjami', 'Obie są obiektami z siatką geometryczną',
    'Obie są danymi siatki używanymi przez obiekty', 'Obie są kolekcjami grupującymi obiekty',
  ], 'Kostka jest obiektem typu Mesh, a kamera obiektem typu Camera. Każda ma własne położenie, obrót i skalę.'),
  choice(1, 'mesh', 'Które dane określają kształt siatki kostki?', [
    'Wierzchołki, krawędzie i ściany', 'Położenie, obrót i skala obiektu',
    'Materiały i współrzędne UV', 'Położenie i kierunek widoku 3D',
  ], 'Mesh opisuje geometrię przez punkty i ich połączenia. Transformacje określają, jak cały obiekt jest ustawiony w scenie.'),
  choice(1, 'viewport', 'Czym jest 3D Viewport?', ['Obszarem oglądania, zaznaczania i edycji elementów w scenie', 'Panelem ustawień renderu', 'Listą nazw obiektów', 'Osią czasu animacji']),
  choice(1, 'cursor', 'Czym jest 3D Cursor?', ['Znacznikiem w scenie, który m.in. wskazuje miejsce dodawania obiektów', 'Pozycją kursora myszy na ekranie', 'Środkiem kamery', 'Osią obrotu świata']),
  choice(1, 'object-mode', 'Czym jest Object Mode?', ['Trybem pracy z całymi obiektami', 'Trybem edycji pojedynczych wierzchołków', 'Trybem malowania tekstur', 'Trybem odtwarzania animacji']),
  choice(1, 'location', 'Czym jest Location?', ['Położeniem obiektu opisanym przez X, Y i Z', 'Kątem obrotu obiektu', 'Rozmiarem obiektu', 'Nazwą aktywnego układu narzędzi']),
  choice(1, 'file-format', 'Czym jest format pliku .blend?', ['Natywnym formatem pliku projektu Blendera', 'Formatem pojedynczej tekstury', 'Nazwą domyślnego modelu', 'Rozszerzeniem filmu po renderze']),
  scene(2, 'select'),
] }

export default topic
