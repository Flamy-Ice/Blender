import { courseModules } from './course'

export type Region = 'viewport' | 'outliner' | 'properties' | 'timeline' | 'workspaces'
export type Action = 'orbit' | 'pan' | 'zoom' | 'select' | 'context' | 'front' | 'right' | 'top' | 'projection'
  | 'frame' | 'home' | 'add' | 'all' | 'none' | 'delete' | 'rename' | 'scale' | 'item'
  | 'reset' | 'undo' | 'save' | 'confirm' | 'cancel'
export const meshSelectionModes = ['vertex', 'edge', 'face'] as const
export type MeshSelectionMode = typeof meshSelectionModes[number]
export type MoveAxis = 'X' | 'Y' | 'Z'
export type TransformOrientation = 'Global' | 'Local'
export type TransformProperty = 'location' | 'rotation' | 'scale'
export type OriginCommand = 'origin-to-geometry' | 'geometry-to-origin' | 'origin-to-cursor'
export const geometrySnapTargets = ['Vertex', 'Edge', 'Face'] as const
export type GeometrySnapTarget = typeof geometrySnapTargets[number]
export type SnapTarget = 'Increment' | 'Grid' | GeometrySnapTarget
type SnapGoal = 'snap-increment' | 'snap-vertex' | 'snap-edge' | 'snap-face'
type PrecisionTask = {
  operation: 'move' | 'rotate' | 'scale'; axis: MoveAxis; exclude: boolean; value: number | null
  constraintOrientation?: TransformOrientation; headerOrientation?: TransformOrientation
}
export const precisionTasks = {
  'precision-move-x': { operation: 'move', axis: 'X', exclude: false, value: 2 },
  'precision-move-xy': { operation: 'move', axis: 'Z', exclude: true, value: null },
  'precision-rotate-z': { operation: 'rotate', axis: 'Z', exclude: false, value: -45 },
  'precision-scale-x': { operation: 'scale', axis: 'X', exclude: false, value: 0.5 },
  'precision-scale-xy': { operation: 'scale', axis: 'Z', exclude: true, value: 2 },
  'move-local-x': { operation: 'move', axis: 'X', exclude: false, value: 2, constraintOrientation: 'Local', headerOrientation: 'Global' },
  'scale-local-x': { operation: 'scale', axis: 'X', exclude: false, value: 1.5, constraintOrientation: 'Local', headerOrientation: 'Local' },
  'rotate-at-origin': { operation: 'rotate', axis: 'Z', exclude: false, value: 90 },
} as const satisfies Record<string, PrecisionTask>
type PrecisionGoal = keyof typeof precisionTasks
type LessonThreeGoal = PrecisionGoal | 'scale-to-width' | 'set-dimension-y' | 'set-metric-width'
  | SnapGoal | 'duplicate-z' | `clear-${TransformProperty}` | OriginCommand
export type SceneGoal = Action | 'enter-edit-mode' | 'enter-object-mode' | 'edit-mode' | `mesh-${MeshSelectionMode}`
  | 'xray-enable' | 'xray-visible' | 'xray-all'
  | `move-vertex-${MoveAxis}` | 'move-vertex-X-2'
  | 'shortcut-tab' | `shortcut-select-${MeshSelectionMode}` | 'shortcut-extend-selection'
  | 'shortcut-box-select' | 'shortcut-xray' | 'shortcut-grab' | `shortcut-grab-${MoveAxis}` | LessonThreeGoal

export function precisionTask(goal: SceneGoal): PrecisionTask | undefined {
  return Object.hasOwn(precisionTasks, goal) ? precisionTasks[goal as PrecisionGoal] : undefined
}

export type Axes = readonly [string, string, string]
export type SnapTargetOption = { targets: readonly [GeometrySnapTarget, GeometrySnapTarget, GeometrySnapTarget] }
type Option = string | Axes | SnapTargetOption
type Base = { id: string; topic: string; prompt: string; explanation: string }

export type Question = Base & (
  | { kind: 'choice'; options: Option[]; answer: number }
  | { kind: 'region'; target: Region }
  | { kind: 'match' }
  | { kind: 'scene'; action: SceneGoal; numericScale?: number }
)

const topic = courseModules[0].topics[0]
const base = (id: string, prompt: string, explanation: string): Base => ({ id: `l01-${id}`, topic, prompt, explanation })
const choice = (id: string, prompt: string, options: Option[], explanation?: string, lesson = 1): Question =>
  ({
    id: `l${String(lesson).padStart(2, '0')}-${id}`,
    topic: courseModules[0].topics[lesson - 1],
    prompt, explanation: explanation ?? String(options[0]), kind: 'choice', options, answer: 0,
  })

const lessonTwoChoice = (id: string, prompt: string, options: Option[], explanation: string): Question =>
  choice(id, prompt, options, explanation, 2)

const lessonThreeChoice = (id: string, prompt: string, options: Option[], explanation: string): Question =>
  choice(id, prompt, options, explanation, 3)

function lessonThreeExercise(action: LessonThreeGoal,
  prompt: string, explanation: string): Question {
  return { id: `l03-${action}`, topic: courseModules[0].topics[2], kind: 'scene', action, prompt, explanation }
}

export const regions: Record<Region, string> = {
  viewport: '3D Viewport', outliner: 'Outliner', properties: 'Properties', timeline: 'Timeline', workspaces: 'Workspaces',
}

const actionText: Record<Action, [string, string]> = {
  orbit: ['Obejrzyj obiekt z innej strony, obracając widok dookoła niego.', 'Przeciągnij myszą z wciśniętym środkowym przyciskiem (MMB).'],
  zoom: ['Przybliż lub oddal obiekt bez zmieniania jego rozmiaru.', 'Przewiń kółko myszy nad sceną.'],
  pan: ['Przesuń kadr na bok lub w górę bez obracania widoku.', 'Przytrzymaj Shift i przeciągnij z wciśniętym MMB.'],
  select: ['Zaznacz jeden obiekt na scenie.', 'Kliknij obiekt lewym przyciskiem myszy.'],
  context: ['Otwórz menu kontekstowe sceny.', 'Kliknij prawym przyciskiem myszy w obszarze sceny.'],
  front: ['Ustaw widok z przodu.', 'Naciśnij Numpad 1.'],
  right: ['Ustaw widok z prawej strony.', 'Naciśnij Numpad 3.'],
  top: ['Ustaw widok z góry.', 'Naciśnij Numpad 7.'],
  projection: ['Przełącz perspektywę na widok ortograficzny lub odwrotnie.', 'Naciśnij Numpad 5.'],
  frame: ['Skup widok na zaznaczonej kostce.', 'Naciśnij Numpad . (kropka na klawiaturze numerycznej).'],
  home: ['Dopasuj kadr do wszystkich obiektów na scenie.', 'Naciśnij Home.'],
  add: ['Dodaj nową bryłę z menu Add.', 'Naciśnij Shift + A i wybierz bryłę z menu Mesh.'],
  all: ['Zaznacz wszystkie obiekty na scenie.', 'Naciśnij A.'],
  none: ['Odznacz wszystkie obiekty za pomocą skrótu klawiaturowego.', 'Naciśnij Alt + A.'],
  delete: ['Usuń zaznaczoną kostkę ze sceny.', 'Naciśnij X i potwierdź usunięcie.'],
  rename: ['Nadaj zaznaczonej kostce nową nazwę.', 'Naciśnij F2, wpisz inną nazwę i zatwierdź Enterem.'],
  scale: ['Zmień skalę zaznaczonej kostki.', 'Naciśnij S, wpisz wartość inną niż 1 i zatwierdź Enterem.'],
  item: ['Otwórz panel boczny Item.', 'Naciśnij N, gdy aktywny jest widok 3D.'],
  reset: ['Przenieś kursor 3D do początku układu i dopasuj widok.', 'Naciśnij Shift + C.'],
  undo: ['Cofnij ostatnią zmianę skali zaznaczonej kostki.', 'Naciśnij Ctrl + Z.'],
  save: ['Użyj skrótu zapisującego projekt.', 'Naciśnij Ctrl + S. W tym ćwiczeniu zapis jest symulowany.'],
  confirm: ['Zatwierdź rozpoczętą zmianę skali klawiaturą.', 'Naciśnij Enter.'],
  cancel: ['Anuluj rozpoczętą zmianę skali klawiaturą.', 'Naciśnij Esc.'],
}

const scene = (section: number, action: Action): Question => {
  if (section === 5 && action === 'scale') return {
    ...base('s5-scale', 'Zwiększ skalę zaznaczonej kostki 1,5 raza (o 50%), wpisując mnożnik cyframi.',
      'Naciśnij S, wpisz 1,5 lub 1.5 i zatwierdź Enterem. W tym zadaniu liczy się wpisany mnożnik.'),
    kind: 'scene', action, numericScale: 1.5,
  }
  const [prompt, explanation] = actionText[action]
  return { ...base(`s${section}-${action}`, prompt, explanation), kind: 'scene', action }
}

type LessonSection = { number: number; title: string; questions: Question[] }
export const lessonSections: Partial<Record<number, LessonSection[]>> = {
  1: [
    { number: 1, title: 'Przestrzeń 3D i współrzędne', questions: [
      choice('depth', 'Jaki trzeci wymiar dochodzi do szerokości i wysokości w przestrzeni 3D?', [
        'Głębokość', 'Szerokość', 'Wysokość', 'Przekątna',
      ], 'Dochodzi głębokość, czyli niezależny kierunek prostopadły do płaszczyzny 2D.'),
      choice('axis-colors', 'Jakie kolory mają osie X, Y i Z w Blenderze?', [
        ['red', 'green', 'blue'], ['blue', 'green', 'red'], ['green', 'blue', 'red'], ['red', 'blue', 'green'],
      ], 'X jest czerwona, Y zielona, a Z niebieska.'),
      choice('origin', 'Jakie współrzędne ma początek układu współrzędnych (World Origin)?', ['(0, 0, 0)', '(1, 1, 1)', '(0, 0, 1)', '(1, 0, 0)'], 'World Origin to początek układu współrzędnych: X = 0, Y = 0 i Z = 0.'),
    ] },
    { number: 2, title: 'Podstawowe pojęcia', questions: [
      choice('scene', 'Czym jest Scena (Scene)?', ['Przestrzenią zawierającą elementy projektu', 'Pojedynczym modelem w projekcie', 'Listą skrótów klawiaturowych', 'Jedną klatką animacji']),
      choice('object', 'Czym jest Object?', ['Osobnym elementem sceny, np. modelem, kamerą lub światłem', 'Pojedynczą ścianą siatki', 'Folderem z plikami projektu', 'Trybem wyświetlania materiałów']),
      choice('mesh', 'Czym jest Mesh?', ['Siatką geometryczną używaną do budowy modeli 3D', 'Kamerą do podglądu sceny', 'Edytorem ustawień', 'Układem współrzędnych świata']),
      choice('viewport', 'Czym jest 3D Viewport?', ['Obszarem oglądania, zaznaczania i edycji elementów w scenie', 'Panelem ustawień renderu', 'Listą nazw obiektów', 'Osią czasu animacji']),
      choice('cursor', 'Czym jest 3D Cursor?', ['Znacznikiem w scenie, który m.in. wskazuje miejsce dodawania obiektów', 'Pozycją kursora myszy na ekranie', 'Środkiem kamery', 'Osią obrotu świata']),
      choice('object-mode', 'Czym jest Object Mode?', ['Trybem pracy z całymi obiektami', 'Trybem edycji pojedynczych wierzchołków', 'Trybem malowania tekstur', 'Trybem odtwarzania animacji']),
      choice('location', 'Czym jest Location?', ['Położeniem obiektu opisanym przez X, Y i Z', 'Kątem obrotu obiektu', 'Rozmiarem obiektu', 'Nazwą aktywnego układu narzędzi']),
      choice('file-format', 'Czym jest format pliku .blend?', ['Natywnym formatem pliku projektu Blendera', 'Formatem pojedynczej tekstury', 'Nazwą domyślnego modelu', 'Rozszerzeniem filmu po renderze']),
    ] },
    { number: 3, title: 'Interfejs Blendera', questions: [
      choice('ui-viewport', 'Do czego służy 3D Viewport?', ['Do oglądania sceny i pracy z jej obiektami', 'Do przeglądania plików projektu', 'Do pracy z klatkami animacji', 'Do zmieniania układu całego interfejsu']),
      choice('ui-outliner', 'Czym jest Outliner?', ['Listą obiektów i kolekcji sceny', 'Edytorem materiałów', 'Panelem odtwarzania animacji', 'Widokiem z kamery']),
      choice('ui-properties', 'Czym jest Properties?', ['Edytorem ustawień obiektów, sceny i innych elementów', 'Edytorem listy obiektów', 'Zestawem gotowych układów narzędzi', 'Widokiem z góry']),
      choice('ui-timeline', 'Czym jest Timeline?', ['Edytorem do pracy z czasem i klatkami animacji', 'Listą obiektów sceny', 'Miejscem ustawienia kursora 3D', 'Edytorem UV']),
      choice('ui-workspaces', 'Czym są Workspaces?', ['Gotowymi układami narzędzi, np. Layout i Modeling', 'Przypisanymi materiałami obiektu', 'Kolekcjami obiektów w scenie', 'Trybami podglądu perspektywy']),
      ...(Object.entries(regions) as [Region, string][]).map(([target, name]): Question => ({
        ...base(`find-${target}`, `Wskaż ${name} na schemacie interfejsu.`,
          { viewport: '3D Viewport zajmuje główny obszar ze sceną.', outliner: 'Outliner to lista obiektów po prawej u góry.', properties: 'Properties mieści się po prawej pod Outlinerem.', timeline: 'Timeline biegnie pod głównym widokiem.', workspaces: 'Workspaces to pasek zakładek u góry.' }[target]),
        kind: 'region', target,
      })),
    ] },
    { number: 4, title: 'Poruszanie się w Viewporcie', questions:
      (['orbit', 'zoom', 'pan', 'front', 'right', 'top', 'projection', 'home', 'frame'] as const).map(action => scene(4, action)) },
    { number: 5, title: 'Obiekty i podstawowe operacje', questions: [
      choice('primitives', 'Czym są Mesh Primitives?', ['Gotowymi podstawowymi bryłami siatkowymi', 'Trybami cieniowania sceny', 'Rodzajami oświetlenia', 'Wstępnie zapisanymi animacjami']),
      { ...base('match-primitives', 'Dopasuj nazwy do sześciu brył.',
        'Plane jest płaszczyzną, Cube sześcianem, UV Sphere kulą z pierścieniami, Cylinder walcem, Cone stożkiem, a Icosphere kulą z trójkątnymi ścianami.'), kind: 'match' },
      ...(['select', 'add', 'delete', 'rename', 'scale'] as const).map(action => scene(5, action)),
    ] },
    { number: 6, title: 'Panel Item i transformacje', questions: [
      scene(6, 'item'),
      choice('item-location', 'Czym jest Location w panelu Item?', ['Położeniem obiektu', 'Obrotem obiektu', 'Skalą obiektu', 'Wymiarami obiektu']),
      choice('item-rotation', 'Czym jest Rotation w panelu Item?', ['Obrotem obiektu', 'Położeniem obiektu', 'Skalą obiektu', 'Wymiarami obiektu']),
      choice('item-scale', 'Czym jest Scale w panelu Item?', ['Mnożnikiem skali obiektu na każdej osi', 'Położeniem środka obiektu', 'Kątem obrotu obiektu', 'Rozmiarem obiektu w jednostkach sceny']),
      choice('item-dimensions', 'Czym są Dimensions w panelu Item?', ['Wymiarami obiektu w jednostkach sceny', 'Mnożnikami skali', 'Współrzędnymi położenia', 'Kątami obrotu']),
    ] },
    { number: 7, title: 'Skróty', questions:
      (Object.keys(actionText) as Action[]).map(action => scene(7, action)) },
  ],
  2: [
    { number: 1, title: 'Budowa siatki geometrycznej', questions: [
      lessonTwoChoice('mesh', 'Czym jest siatka geometryczna (Mesh)?', [
        'Strukturą opisującą kształt modelu',
        'Siatką pomocniczą widoczną w widoku 3D',
        'Zestawem materiałów nałożonych na model',
        'Układem współrzędnych sceny',
      ], 'Siatka opisuje geometrię modelu. Zmieniając położenie jej wierzchołków, możesz zmienić jego kształt.'),
      lessonTwoChoice('mesh-elements', 'Jakie są podstawowe elementy siatki?', [
        'Wierzchołki, krawędzie i ściany',
        'Położenie, obrót i skala',
        'Materiały, tekstury i kolory',
        'Osie, współrzędne i jednostki',
      ], 'Podstawowe elementy siatki to wierzchołki (Vertices), krawędzie (Edges) i ściany (Faces).'),
      lessonTwoChoice('mesh-objects', 'Który zestaw składa się wyłącznie z obiektów siatkowych?', [
        'Kostka, kula UV i płaszczyzna',
        'Kostka, kamera i płaszczyzna',
        'Kula UV, światło i płaszczyzna',
        'Kostka, krzywa Béziera i kula UV',
      ], 'Kostka (Cube), kula UV (UV Sphere) i płaszczyzna (Plane) to przykłady obiektów typu Mesh.'),
      lessonTwoChoice('vertex', 'Czym jest wierzchołek (Vertex)?', [
        'Pojedynczym punktem siatki w przestrzeni 3D',
        'Odcinkiem łączącym dwa punkty siatki',
        'Fragmentem powierzchni siatki',
        'Punktem obrotu całego obiektu',
      ], 'Wierzchołek to pojedynczy punkt siatki, którego położenie określają współrzędne X, Y i Z.'),
      lessonTwoChoice('edge', 'Czym jest krawędź (Edge)?', [
        'Odcinkiem łączącym dwa wierzchołki',
        'Pojedynczym punktem siatki',
        'Powierzchnią ograniczoną przez kilka odcinków',
        'Osią obrotu obiektu',
      ], 'Krawędź łączy dokładnie dwa wierzchołki. Krawędzie mogą tworzyć obrys ściany.'),
      lessonTwoChoice('face', 'Czym jest ściana (Face)?', [
        'Fragmentem powierzchni siatki ograniczonym przez co najmniej trzy krawędzie',
        'Odcinkiem między dwoma wierzchołkami',
        'Zbiorem punktów bez połączeń',
        'Materiałem przypisanym do całej siatki',
      ], 'Ściana jest wielokątem. Może być trójkątem, czworokątem lub mieć więcej boków.'),
      lessonTwoChoice('cube-counts', 'Ile wierzchołków, krawędzi i ścian ma domyślna kostka w Blenderze?', [
        '8 wierzchołków, 12 krawędzi i 6 ścian',
        '8 wierzchołków, 12 krawędzi i 12 ścian',
        '6 wierzchołków, 12 krawędzi i 8 ścian',
        '8 wierzchołków, 6 krawędzi i 12 ścian',
      ], 'Domyślna kostka ma 8 wierzchołków, 12 krawędzi i 6 kwadratowych ścian.'),
    ] },
    { number: 2, title: 'Object Mode i Edit Mode', questions: [
      lessonTwoChoice('mode-edit', 'Czym jest Edit Mode?', [
        'Trybem edycji elementów siatki', 'Trybem pracy z całymi obiektami', 'Trybem malowania tekstur', 'Trybem podglądu renderu',
      ], 'Edit Mode pozwala edytować wierzchołki, krawędzie i ściany zaznaczonego obiektu siatkowego.'),
      lessonTwoChoice('mode-move', 'Jak działa polecenie G w Edit Mode?', [
        'Przesuwa zaznaczone elementy siatki', 'Przesuwa cały obiekt', 'Przesuwa kursor 3D', 'Przesuwa widok 3D',
      ], 'G przesuwa zaznaczoną geometrię w Edit Mode. W Object Mode G przesuwa zaznaczony obiekt w całości.'),
      lessonTwoChoice('mode-scale', 'Jak działa skalowanie w Edit Mode?', [
        'Zmienia rozmiar zaznaczonej geometrii', 'Zmienia wartości Scale całego obiektu', 'Przybliża lub oddala widok 3D', 'Zmienia rozmiar siatki pomocniczej',
      ], 'W Edit Mode S skaluje zaznaczoną geometrię. Wartości Scale obiektu pozostają takie same.'),
      lessonTwoChoice('mode-add', 'Co się stanie, gdy dodasz bryłę w Edit Mode?', [
        'Bryła staje się częścią edytowanej siatki', 'Bryła powstaje jako osobny obiekt', 'Bryła zastępuje całą edytowaną siatkę', 'Bryła zastępuje zaznaczone elementy siatki',
      ], 'Dodana bryła staje się częścią siatki edytowanego obiektu. W Object Mode powstałby osobny obiekt.'),
      lessonTwoChoice('mode-delete', 'Jak działa usuwanie w Edit Mode?', [
        'Można usunąć wybrane elementy siatki', 'Zawsze usuwa cały obiekt', 'Zawsze usuwa całą siatkę', 'Ukrywa zaznaczone elementy siatki',
      ], 'Po naciśnięciu X możesz wybrać, które elementy siatki usunąć, np. zaznaczone ściany.'),
      {
        id: 'l02-enter-edit-mode', topic: courseModules[0].topics[1], kind: 'scene', action: 'enter-edit-mode',
        prompt: 'Wejdź do Edit Mode.',
        explanation: 'Gdy obiekt siatkowy jest zaznaczony, Tab w widoku 3D przełącza go do Edit Mode.',
      },
      {
        id: 'l02-enter-object-mode', topic: courseModules[0].topics[1], kind: 'scene', action: 'enter-object-mode',
        prompt: 'Wejdź do Object Mode.',
        explanation: 'Tab w widoku 3D przełącza z Edit Mode do Object Mode.',
      },
    ] },
    { number: 3, title: 'Zaznaczanie elementów siatki', questions: meshSelectionModes.map((mode, index) => {
      const { name, elements } = {
        vertex: { name: 'Vertex Select', elements: 'wierzchołków' },
        edge: { name: 'Edge Select', elements: 'krawędzi' },
        face: { name: 'Face Select', elements: 'ścian' },
      }[mode]
      return {
        id: `l02-mesh-${mode}`, topic: courseModules[0].topics[1], kind: 'scene', action: `mesh-${mode}`,
        prompt: `Włącz ${name} w Edit Mode.`,
        explanation: `W Edit Mode klawisz ${index + 1} w górnym rzędzie klawiatury włącza zaznaczanie ${elements}. Możesz też kliknąć ikonę ${name} na pasku widoku.`,
      }
    }) },
    { number: 4, title: 'X-Ray — zaznaczanie przez geometrię', questions: [
      {
        id: 'l02-xray-enable', topic: courseModules[0].topics[1], kind: 'scene', action: 'xray-enable',
        prompt: 'Włącz X-Ray w Edit Mode.',
        explanation: 'Tab przełącza między Object Mode a Edit Mode, a Alt + Z włącza lub wyłącza X-Ray. Kolejność przełączeń jest dowolna.',
      },
      {
        id: 'l02-xray-visible', topic: courseModules[0].topics[1], kind: 'scene', action: 'xray-visible',
        prompt: 'Zaznacz widoczne wierzchołki kostki. Przytrzymaj lewy przycisk myszy i przeciągnij kursor tak, by objąć całą kostkę.',
        explanation: 'Gdy X-Ray jest wyłączony, ramka zaznaczania obejmuje tylko wierzchołki widoczne z bieżącego ujęcia.',
      },
      {
        id: 'l02-xray-all', topic: courseModules[0].topics[1], kind: 'scene', action: 'xray-all',
        prompt: 'Zaznacz wszystkie wierzchołki kostki. Przytrzymaj lewy przycisk myszy i przeciągnij kursor tak, by objąć całą kostkę.',
        explanation: 'W trybie X-Ray ramka obejmuje wszystkie osiem wierzchołków, także te za powierzchnią kostki.',
      },
    ] },
    { number: 5, title: 'Zmiana kształtu siatki', questions: [
      ...(['X', 'Y', 'Z'] as const).map((axis): Question => ({
        id: `l02-move-vertex-${axis.toLowerCase()}`, topic: courseModules[0].topics[1], kind: 'scene', action: `move-vertex-${axis}`,
        prompt: `Przesuń dowolny wierzchołek wzdłuż osi ${axis}.`,
        explanation: `Zaznacz wierzchołek, naciśnij G, a następnie ${axis}. Przesuń mysz lub wpisz odległość i zatwierdź Enterem.`,
      })),
      {
        id: 'l02-move-vertex-x-2', topic: courseModules[0].topics[1], kind: 'scene', action: 'move-vertex-X-2',
        prompt: 'Przesuń dowolny wierzchołek o 2 jednostki wzdłuż osi X.',
        explanation: 'Zaznacz wierzchołek i użyj kolejno G, X, 2 i Enter. Odległość 2 jednostek można odłożyć w dowolnym kierunku na osi X.',
      },
    ] },
    { number: 6, title: 'Skróty', questions: [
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
    ] },
  ],
  3: [
    { number: 1, title: 'Precyzyjne transformacje', questions: [
      lessonThreeChoice('absolute-location', 'Chcesz ustawić Location X dokładnie na 2. Gdzie wpiszesz tę wartość?', [
        'W polu X sekcji Location w panelu Item', 'Po naciśnięciu G, a potem X',
        'W polu X sekcji Scale', 'W polu X sekcji Rotation',
      ], 'W polu Location wpisujesz współrzędną docelową. Wartość wpisana po G i X określa przesunięcie względem bieżącej pozycji.'),
      lessonThreeChoice('view-rotation', 'Wokół której osi obraca się obiekt po naciśnięciu R, zanim wybierzesz X, Y lub Z?', [
        'Wokół osi widoku', 'Wokół globalnej osi X', 'Wokół globalnej osi Y', 'Wokół globalnej osi Z',
      ], 'R rozpoczyna obrót wokół osi widoku. Naciśnięcie X, Y lub Z ogranicza obrót do wybranej osi.'),
      lessonThreeChoice('plane-constraint', 'Co robi Shift + Z podczas przesuwania lub skalowania w orientacji Global?', [
        'Ogranicza transformację do płaszczyzny XY', 'Ogranicza transformację do osi Z',
        'Ogranicza transformację do płaszczyzny XZ', 'Przywraca transformację we wszystkich trzech osiach',
      ], 'Shift + Z wyklucza oś Z. Transformacja działa wtedy wzdłuż X i Y.'),
      lessonThreeExercise('precision-move-x', 'Przesuń kostkę o 2 jednostki w dodatnim kierunku osi X. Wpisz odległość cyframi.',
        'Naciśnij G, X, 2 i Enter. Przesunięcie o 2 z pozycji startowej X = 3 daje X = 5.'),
      lessonThreeExercise('precision-rotate-z', 'Obróć kostkę o −45° wokół osi Z. Wpisz kąt cyframi.',
        'Naciśnij R, Z, wpisz −45 i zatwierdź Enterem. Znak minus odwraca kierunek obrotu.'),
      lessonThreeExercise('precision-scale-x', 'Zmniejsz kostkę o połowę tylko wzdłuż osi X. Wpisz mnożnik cyframi.',
        'Naciśnij S, X, wpisz 0,5 lub 0.5 i zatwierdź Enterem. Rozmiary wzdłuż Y i Z pozostają takie same.'),
      lessonThreeExercise('precision-move-xy', 'Przesuń kostkę myszą w płaszczyźnie XY. Wyklucz oś Z za pomocą skrótu.',
        'Naciśnij G, potem Shift + Z, przesuń mysz i zatwierdź. Po wykluczeniu osi Z wysokość kostki się nie zmienia.'),
      lessonThreeExercise('precision-scale-xy', 'Zwiększ kostkę dwukrotnie wzdłuż X i Y. Wyklucz oś Z i wpisz mnożnik cyframi.',
        'Naciśnij S, potem Shift + Z, wpisz 2 i zatwierdź Enterem. Skala na osi Z pozostaje taka sama.'),
    ] },
    { number: 2, title: 'Zależność Scale i Dimensions', questions: [
      lessonThreeChoice('scale-versus-dimensions', 'Nowa kostka ma Scale X = 1. Jaki wymiar wzdłuż X pokazuje pole Dimensions?', [
        '2 jednostki', '1 jednostkę', '0 jednostek', '3 jednostki',
      ], 'Dimensions X pokazuje szerokość kostki. Scale X = 1 oznacza, że jej bazowa szerokość 2 jednostek jest pomnożona przez 1.'),
      lessonThreeChoice('dimensions-after-scale', 'Skalujesz nową kostkę poleceniem S → Z → 0,1. Co pokażą pola Scale Z i Dimensions Z?', [
        'Scale Z = 0,1 i Dimensions Z = 0,2', 'Scale Z = 0,1 i Dimensions Z = 0,1',
        'Scale Z = 0,2 i Dimensions Z = 0,1', 'Scale Z = 1 i Dimensions Z = 0,2',
      ], 'Skala na osi Z wynosi 0,1. Bazowa wysokość kostki 2 jednostki pomnożona przez 0,1 daje 0,2 jednostki.'),
      lessonThreeExercise('scale-to-width', 'Kostka ma szerokość 6 jednostek. Przeskaluj ją wzdłuż osi X tak, by miała 9 jednostek szerokości.',
        'Podziel wymiar docelowy przez aktualny: 9 ÷ 6 = 1,5. Naciśnij S, X, wpisz 1,5 i zatwierdź Enterem.'),
      lessonThreeExercise('set-dimension-y', 'Wpisz 3,5 w polu Dimensions Y w panelu Item i zatwierdź Enterem.',
        'Bezpośrednio w Dimensions Y wpisujesz wymiar docelowy. Dla nowej kostki zmiana z 2 do 3,5 daje Scale Y = 1,75.'),
    ] },
    { number: 3, title: 'Resetowanie transformacji', questions: [
      lessonThreeChoice('clear-versus-undo', 'Zmieniasz kształt kostki w Edit Mode, a potem przesuwasz ją w Object Mode. Co zrobi Alt + G?', [
        'Ustawi Location na (0, 0, 0) i zachowa zmieniony kształt', 'Przywróci pozycję kostki sprzed ostatniego przesunięcia',
        'Przywróci pierwotny kształt kostki', 'Ustawi Location, Rotation i Scale na wartości domyślne',
      ], 'Alt + G ustawia Location na (0, 0, 0). Reset dotyczy położenia obiektu, więc zmiany w siatce z Edit Mode pozostają widoczne.'),
      lessonThreeExercise('clear-location', 'Przywróć kostkę do początku układu współrzędnych skrótem resetującym Location.',
        'Alt + G ustawia Location na (0, 0, 0). Wyciągnięty wierzchołek kostki pozostaje na swoim miejscu względem siatki.'),
      lessonThreeExercise('clear-rotation', 'Wyzeruj obrót zaznaczonej kostki skrótem klawiaturowym.',
        'Alt + R ustawia Rotation na (0°, 0°, 0°). Położenie i skala obiektu się nie zmieniają.'),
      lessonThreeExercise('clear-scale', 'Przywróć skalę zaznaczonej kostki do 1 na każdej osi. Użyj skrótu klawiaturowego.',
        'Alt + S ustawia Scale na (1, 1, 1) w Object Mode. Położenie i obrót obiektu się nie zmieniają.'),
    ] },
    { number: 4, title: 'Global i Local — orientacja transformacji', questions: [
      lessonThreeChoice('global-local-axes', 'Obracasz obiekt. Które osie zmieniają kierunek razem z nim?', [
        'Osie Local', 'Osie Global', 'Osie Global i Local', 'Żadna z tych osi',
      ], 'Osie Local obracają się z obiektem. Osie Global nadal wskazują kierunki układu współrzędnych sceny.'),
      lessonThreeExercise('move-local-x', 'Przesuń bryłę o 2 jednostki w dodatnim kierunku jej lokalnej osi X. Zostaw Global w nagłówku.',
        'W orientacji Global naciśnij G, X, jeszcze raz X, wpisz 2 i zatwierdź Enterem. Drugie X przełącza ograniczenie na lokalną oś bryły.'),
      lessonThreeExercise('scale-local-x', 'Wybierz Local w nagłówku widoku 3D. Zwiększ długość bryły wzdłuż jej osi X półtora raza.',
        'W menu orientacji wybierz Local. Naciśnij S, X, wpisz 1,5 lub 1.5 i zatwierdź Enterem. Skalowanie działa wzdłuż obróconej osi bryły.'),
    ] },
    { number: 5, title: 'Object Origin i Pivot Point', questions: [
      lessonThreeChoice('origin-location', 'Pomarańczowa kropka zaznaczonego obiektu leży poza jego bryłą. Czyje współrzędne pokazuje Location?', [
        'Punktu Origin, czyli tej kropki', 'Środka geometrii obiektu', 'Kursora 3D', 'Środka widoku 3D',
      ], 'Location opisuje położenie Origin. W Object Mode, przy jednym zaznaczonym obiekcie i Median Point, obrót i skala odbywają się wokół tego punktu.'),
      lessonThreeChoice('geometry-to-origin', 'Chcesz przesunąć całą bryłę tak, by jej środek znalazł się w obecnym punkcie Origin. Które polecenie wybierzesz?', [
        'Geometry to Origin', 'Origin to Geometry', 'Origin to 3D Cursor', 'Clear Location',
      ], 'Geometry to Origin przesuwa siatkę do punktu Origin. Origin to Geometry przesuwa sam punkt Origin do środka siatki.'),
      lessonThreeExercise('origin-to-cursor', 'Przenieś punkt Origin zaznaczonej bryły do kursora 3D. Zachowaj położenie bryły.',
        'W menu Object lub w menu pod prawym przyciskiem myszy wybierz Set Origin → Origin to 3D Cursor. Polecenie znajdziesz też przez F3. Pomarańczowa kropka przesunie się do kursora, a bryła pozostanie w miejscu.'),
      lessonThreeExercise('rotate-at-origin', 'Otwórz drzwi, obracając je o 90° wokół osi Z. Ich punkt Origin jest przy zawiasie.',
        'Naciśnij R, Z, wpisz 90 i zatwierdź Enterem. Przy jednym zaznaczonym obiekcie i Median Point zawias zostaje w miejscu, a geometria obraca się wokół niego.'),
    ] },
    { number: 6, title: 'Jednostki i rzeczywiste wymiary', questions: [
      lessonThreeChoice('units-panel', 'Gdzie ustawisz system Metric i sposób wyświetlania długości w Blenderze?', [
        'W Scene Properties → Units', 'W panelu Item → Transform', 'W Object Properties → Dimensions', 'W menu Viewport Shading',
      ], 'Scene Properties → Units zawiera Unit System, Unit Scale i Length. Opcja Meters w polu Length ustawia wyświetlanie długości w metrach.'),
      lessonThreeChoice('metric-unit-scale', 'Ilu metrom odpowiada jedna jednostka Blendera przy ustawieniach Metric i Unit Scale = 1,0?', [
        '1 metrowi', '0,1 metra', '0,01 metra', '100 metrom',
      ], 'Przy Metric i Unit Scale = 1,0 jedna jednostka Blendera odpowiada jednemu metrowi.'),
      lessonThreeExercise('set-metric-width', 'Ustaw szerokość bryły na 40 cm w polu Dimensions X w panelu Item.',
        'Otwórz Item klawiszem N, wpisz 0,4 lub 40cm w Dimensions X i zatwierdź Enterem. Obie wartości oznaczają 0,40 m.'),
    ] },
    { number: 7, title: 'Snap — przyciąganie', questions: [
      lessonThreeChoice('snap-targets', 'Który zestaw poprawnie podpisuje wyróżnione elementy siatki?', [
        { targets: ['Vertex', 'Edge', 'Face'] }, { targets: ['Edge', 'Face', 'Vertex'] },
        { targets: ['Face', 'Vertex', 'Edge'] }, { targets: ['Vertex', 'Face', 'Edge'] },
      ], 'Vertex przyciąga do wierzchołków, Edge do krawędzi, a Face do powierzchni ścian.'),
      lessonThreeChoice('snap-vertex-purpose', 'Chcesz zetknąć obiekt dokładnie z narożnikiem innej bryły. Który cel przyciągania wybierzesz?', [
        'Vertex', 'Edge', 'Face', 'Grid',
      ], 'Vertex przyciąga do wierzchołka siatki najbliższego kursora, gdy znajdziesz się dostatecznie blisko.'),
      lessonThreeChoice('snap-edge-purpose', 'Chcesz ustawić obiekt w dowolnym miejscu wzdłuż krawędzi. Który tryb na to pozwala?', [
        'Edge', 'Vertex', 'Edge Center', 'Increment',
      ], 'Edge przyciąga do punktu na krawędzi najbliższego wskaźnikowi. Edge Center celuje w jej środek.'),
      lessonThreeChoice('snap-face-purpose', 'Chcesz postawić detal w wybranym miejscu na górnej ścianie podstawy. Który tryb pozwala wskazać punkt na tej powierzchni?', [
        'Face', 'Vertex', 'Edge', 'Increment',
      ], 'Face przyciąga do miejsca na powierzchni pod kursorem. Kursorem możesz wskazać punkt wewnątrz ściany.'),
      lessonThreeChoice('snap-modifiers', 'Snap jest włączony. Co się stanie podczas przesuwania, gdy przytrzymasz Ctrl?', [
        'Przyciąganie wyłączy się na czas trzymania Ctrl', 'Przyciąganie wyłączy się aż do ponownego użycia magnesu',
        'Obiekt zacznie poruszać się wolniej', 'Snap zmieni typ na Vertex',
      ], 'Ctrl chwilowo odwraca stan Snap. Gdy magnes jest włączony, Ctrl chwilowo wyłącza przyciąganie. Gdy jest wyłączony, Ctrl chwilowo je włącza.'),
      lessonThreeChoice('snap-precision-shift', 'Co daje przytrzymanie Shift przy przesuwaniu myszą?', [
        'Ten sam ruch myszy przesuwa obiekt o mniejszą odległość', 'Na stałe wyłącza przyciąganie',
        'Zablokuje przesuwanie wzdłuż osi Z', 'Przyciąga obiekt do najbliższego wierzchołka',
      ], 'Shift spowalnia reakcję na ruch myszy, dzięki czemu łatwiej precyzyjnie ustawić obiekt.'),
      lessonThreeChoice('snap-toggle-shortcut', 'Który skrót przełącza magnes Snap w nagłówku Viewportu?', [
        'Shift + Tab', 'Tab', 'Alt + Z', 'Ctrl + Tab',
      ], 'Shift + Tab włącza lub wyłącza Snap. Ikona magnesu pokazuje jego aktualny stan.'),
      lessonThreeChoice('snap-relative-increment', 'Kostka zaczyna na X = 0,35. Przesuwasz ją w dodatnim kierunku X o jeden krok Increment równy 1. Gdzie się zatrzyma?', [
        'Na X = 1,35', 'Na X = 1', 'Na X = 0,65', 'Na X = 2',
      ], 'Increment odmierza kroki od pozycji startowej. Absolute Increment Snap wyrównuje ruch do siatki widoku.'),
      lessonThreeChoice('snap-absolute-increment', 'Kostka startuje między liniami siatki. Jak ustawić Increment, żeby jej punkt odniesienia trafiał na linie siatki?', [
        'Włączyć Absolute Increment Snap', 'Przytrzymać Shift przez cały ruch',
        'Wybrać Vertex i najechać na linię siatki', 'Przełączyć orientację na Local',
      ], 'Absolute Increment Snap wyrównuje wynik do siatki. Zwykły Increment odmierza kroki od pozycji początkowej. Osobny tryb Grid celuje w punkt siatki przy wskaźniku.'),
      lessonThreeExercise('snap-increment', 'Włącz Snap i przesuń kostkę myszą o jeden krok Increment w dodatnim kierunku osi X.',
        'Włącz magnes lub naciśnij Shift + Tab. Użyj G, X, przesuń kostkę o jeden krok i zatwierdź. W tym widoku krok wynosi 1 jednostkę.'),
      lessonThreeExercise('snap-vertex', 'Przyciągnij małą kostkę do wierzchołka większej bryły, używając Vertex.',
        'Wybierz Vertex w menu obok magnesu i włącz Snap. Naciśnij G, najedź na widoczny narożnik większej bryły i zatwierdź.'),
      lessonThreeExercise('snap-edge', 'Przyciągnij małą kostkę do dowolnego miejsca na krawędzi większej bryły, używając Edge.',
        'Wybierz Edge w menu obok magnesu i włącz Snap. Naciśnij G, najedź na widoczną krawędź i zatwierdź.'),
      lessonThreeExercise('snap-face', 'Przyciągnij małą kostkę do powierzchni większej bryły, używając Face.',
        'Wybierz Face w menu obok magnesu i włącz Snap. Naciśnij G, wskaż punkt na widocznej ścianie większej bryły i zatwierdź.'),
    ] },
    { number: 8, title: 'Duplikowanie i rozmieszczanie obiektów', questions: [
      lessonThreeChoice('duplicate-spacing', 'Dwie płyty mają po 4 cm grubości. Ich środki są oddalone o 60 cm. Ile wolnego miejsca jest między płytami?', [
        '56 cm', '60 cm', '52 cm', '64 cm',
      ], 'Każda płyta zajmuje po 2 cm od środka w stronę szczeliny. Odstęp wynosi 60 − 2 − 2 = 56 cm.'),
      lessonThreeChoice('save-as', 'Który skrót zapisuje projekt jako nowy plik pod inną nazwą lub w innym miejscu?', [
        'Ctrl + Shift + S', 'Ctrl + S', 'Shift + D', 'Ctrl + Z',
      ], 'Ctrl + Shift + S otwiera okno Save As, w którym możesz wybrać nazwę i miejsce zapisu.'),
      lessonThreeChoice('duplicate-start', 'Co możesz zrobić od razu po naciśnięciu Shift + D?', [
        'Wybrać oś i przesunąć zaznaczoną kopię', 'Zatwierdzić zapis projektu w nowym pliku',
        'Zmienić nazwę oryginału w otwartym polu tekstowym', 'Wybrać typ nowego obiektu z menu Add',
      ], 'Shift + D tworzy kopię w położeniu oryginału, zaznacza ją i od razu uruchamia przesuwanie. Możesz natychmiast wybrać oś, np. Z.'),
      lessonThreeChoice('duplicate-mesh', 'Po Shift + D przesuwasz wierzchołek kopii w Edit Mode. Co stanie się z siatką oryginału przy domyślnych ustawieniach?', [
        'Zachowa swój kształt', 'Przesunie się w oryginale ten sam wierzchołek',
        'Cała siatka oryginału przesunie się razem z kopią', 'Geometria oryginału zostanie zastąpiona geometrią kopii',
      ], 'Domyślnie Shift + D kopiuje dane siatki. Duplikat powiązany przez Alt + D korzysta ze wspólnej siatki.'),
      lessonThreeChoice('duplicate-cancel-move', 'Naciskasz Shift + D, a zaraz potem Esc. Gdzie znajduje się kopia?', [
        'W tym samym miejscu co oryginał', 'Kopia zostaje usunięta',
        'W miejscu kursora 3D', 'Jedną jednostkę nad oryginałem',
      ], 'Esc anuluje przesunięcie kopii. Duplikat pozostaje zaznaczony i nakłada się na oryginał.'),
      lessonThreeChoice('duplicate-target-offset', 'Płyta ma Location Z = 0,25 m. Kopia ma trafić na Z = 0,85 m. Jaki ruch wzdłuż Z wpiszesz po Shift + D?', [
        '+0,60 m', '+0,85 m', '−0,60 m', '+0,25 m',
      ], 'Wpisujesz różnicę między położeniem docelowym i początkowym: 0,85 m − 0,25 m = 0,60 m.'),
      lessonThreeExercise('duplicate-z', 'Zduplikuj płytę i umieść kopię 0,6 m wyżej wzdłuż osi Z. Wpisz odległość cyframi.',
        'Naciśnij Shift + D, Z, wpisz 0,6 i zatwierdź Enterem. Duplikowanie od razu rozpoczyna przesuwanie kopii.'),
    ] },
  ],
}

function shortcutExercise(action: 'tab' | `select-${MeshSelectionMode}` | 'extend-selection' | 'box-select'
  | 'xray' | 'grab' | `grab-${MoveAxis}`, prompt: string, explanation: string): Question {
  return {
    id: `l02-shortcut-${action.toLowerCase()}`, topic: courseModules[0].topics[1], kind: 'scene',
    action: `shortcut-${action}`, prompt, explanation,
  }
}

export const questions = Object.values(lessonSections).flatMap(sections => sections?.flatMap(section => section.questions) ?? [])

const repeatedChoiceIds = new Map([
  ['l01-ui-viewport', 'l01-viewport'],
  ['l01-item-location', 'l01-location'],
])
const repeatedShortcutGoals = new Map<SceneGoal, SceneGoal>([
  ['shortcut-tab', 'enter-edit-mode'],
  ['shortcut-select-vertex', 'mesh-vertex'],
  ['shortcut-select-edge', 'mesh-edge'],
  ['shortcut-select-face', 'mesh-face'],
  ['shortcut-xray', 'xray-enable'],
  ['shortcut-grab-X', 'move-vertex-X'],
  ['shortcut-grab-Y', 'move-vertex-Y'],
  ['shortcut-grab-Z', 'move-vertex-Z'],
])

export function wholeLessonQuestions(lesson: number): Question[] {
  const seen = new Set<string>()
  return (lessonSections[lesson] ?? []).flatMap(section => section.questions).filter(question => {
    const key = question.kind === 'scene'
      ? `scene:${repeatedShortcutGoals.get(question.action) ?? question.action}`
      : repeatedChoiceIds.get(question.id) ?? question.id
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function shuffle<T>(values: readonly T[]): T[] {
  const copy = [...values]
  for (let index = copy.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1))
    ;[copy[index], copy[swap]] = [copy[swap], copy[index]]
  }
  return copy
}

function randomizeChoices(question: Question): Question {
  if (question.kind !== 'choice') return question
  const correct = question.options[question.answer]
  const options = shuffle(question.options)
  return { ...question, options, answer: options.indexOf(correct) }
}

export function randomizeSession(items: readonly Question[]): Question[] {
  const theory = items.filter(question => question.kind === 'choice')
  const visual = items.filter(question => question.kind === 'region' || question.kind === 'match')
  const simulation = items.filter(question => question.kind === 'scene')
  return [
    ...shuffle(theory).map(randomizeChoices),
    ...shuffle(visual),
    ...shuffle(simulation),
  ]
}
