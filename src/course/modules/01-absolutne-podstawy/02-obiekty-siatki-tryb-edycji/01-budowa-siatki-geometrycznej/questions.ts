import type { CourseTopic } from '../../../../types'
import { choice, questionBase } from '../../../../question-authoring'

const topic: CourseTopic = { number: 1, title: 'Budowa siatki geometrycznej', questions: [
  choice(2, 'mesh', 'Czym jest siatka geometryczna (Mesh)?', [
    'Strukturą opisującą kształt modelu',
    'Siatką pomocniczą widoczną w widoku 3D',
    'Zestawem materiałów nałożonych na model',
    'Układem współrzędnych sceny',
  ], 'Siatka opisuje geometrię modelu. Zmieniając położenie jej wierzchołków, możesz zmienić jego kształt.'),
  choice(2, 'mesh-elements', 'Jakie są podstawowe elementy siatki?', [
    'Wierzchołki, krawędzie i ściany',
    'Położenie, obrót i skala',
    'Materiały, tekstury i kolory',
    'Osie, współrzędne i jednostki',
  ], 'Podstawowe elementy siatki to wierzchołki (Vertices), krawędzie (Edges) i ściany (Faces).'),
  choice(2, 'mesh-objects', 'Który zestaw składa się wyłącznie z obiektów siatkowych?', [
    'Kostka, kula UV i płaszczyzna',
    'Kostka, kamera i płaszczyzna',
    'Kula UV, światło i płaszczyzna',
    'Kostka, krzywa Béziera i kula UV',
  ], 'Kostka (Cube), kula UV (UV Sphere) i płaszczyzna (Plane) to przykłady obiektów typu Mesh.'),
  choice(2, 'vertex', 'Czym jest wierzchołek (Vertex)?', [
    'Pojedynczym punktem siatki w przestrzeni 3D',
    'Odcinkiem łączącym dwa punkty siatki',
    'Fragmentem powierzchni siatki',
    'Punktem obrotu całego obiektu',
  ], 'Wierzchołek to pojedynczy punkt siatki, którego położenie określają współrzędne X, Y i Z.'),
  choice(2, 'edge', 'Czym jest krawędź (Edge)?', [
    'Odcinkiem łączącym dwa wierzchołki',
    'Pojedynczym punktem siatki',
    'Powierzchnią ograniczoną przez kilka odcinków',
    'Osią obrotu obiektu',
  ], 'Krawędź łączy dokładnie dwa wierzchołki. Krawędzie mogą tworzyć obrys ściany.'),
  choice(2, 'face', 'Czym jest ściana (Face)?', [
    'Fragmentem powierzchni siatki ograniczonym przez co najmniej trzy krawędzie',
    'Odcinkiem między dwoma wierzchołkami',
    'Zbiorem punktów bez połączeń',
    'Materiałem przypisanym do całej siatki',
  ], 'Ściana jest wielokątem. Może być trójkątem, czworokątem lub mieć więcej boków.'),
  choice(2, 'cube-counts', 'Ile wierzchołków, krawędzi i ścian ma domyślna kostka w Blenderze?', [
    '8 wierzchołków, 12 krawędzi i 6 ścian',
    '8 wierzchołków, 12 krawędzi i 12 ścian',
    '6 wierzchołków, 12 krawędzi i 8 ścian',
    '8 wierzchołków, 6 krawędzi i 12 ścian',
  ], 'Domyślna kostka ma 8 wierzchołków, 12 krawędzi i 6 kwadratowych ścian.'),
  {
    ...questionBase(2, 'find-edge-mode', 'Włącz w Edit Mode tryb zaznaczania odcinków łączących po dwa wierzchołki.',
      'To krawędzie. Naciśnij 2 w górnym rzędzie klawiatury lub wybierz Edge Select w nagłówku Viewportu.'),
    kind: 'scene', action: 'mesh-edge', repeatOf: 'l02-mesh-edge',
  },
] }

export default topic
