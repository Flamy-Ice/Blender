import { courseModules } from './course'

export type Region = 'viewport' | 'outliner' | 'properties' | 'timeline' | 'workspaces'
export type Action = 'orbit' | 'pan' | 'zoom' | 'select' | 'context' | 'front' | 'right' | 'top' | 'projection'
  | 'frame' | 'home' | 'add' | 'all' | 'none' | 'delete' | 'rename' | 'scale' | 'item'
  | 'reset' | 'undo' | 'save' | 'confirm' | 'cancel'
export const meshSelectionModes = ['vertex', 'edge', 'face'] as const
export type MeshSelectionMode = typeof meshSelectionModes[number]
export type MoveAxis = 'X' | 'Y' | 'Z'
export type SceneGoal = Action | 'enter-edit-mode' | 'enter-object-mode' | 'edit-mode' | `mesh-${MeshSelectionMode}`
  | 'xray-enable' | 'xray-visible' | 'xray-all'
  | `move-vertex-${MoveAxis}` | 'move-vertex-X-2'
  | 'shortcut-tab' | `shortcut-select-${MeshSelectionMode}` | 'shortcut-extend-selection'
  | 'shortcut-box-select' | 'shortcut-xray' | 'shortcut-grab' | `shortcut-grab-${MoveAxis}`

export type Axes = readonly [string, string, string]
type Option = string | Axes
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
  const isOrderedExercise = (question: Question) => question.kind === 'scene' &&
    (question.action === 'enter-edit-mode' || question.action === 'enter-object-mode')
  const randomized = items.filter(question => !isOrderedExercise(question))
  return [
    ...(['choice', 'match', 'region', 'scene'] as const).flatMap(kind =>
      shuffle(randomized.filter(question => question.kind === kind)).map(randomizeChoices)),
    ...items.filter(isOrderedExercise),
  ]
}
