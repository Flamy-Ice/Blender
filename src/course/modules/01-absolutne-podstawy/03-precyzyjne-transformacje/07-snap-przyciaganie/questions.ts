import type { CourseTopic } from '../../../../types'
import { choice, sceneQuestion } from '../../../../question-authoring'

const topic: CourseTopic = { number: 7, title: 'Snap — przyciąganie', questions: [
  choice(3, 'snap-targets', 'Który zestaw poprawnie podpisuje wyróżnione elementy siatki?', [
    { targets: ['Vertex', 'Edge', 'Face'] }, { targets: ['Edge', 'Face', 'Vertex'] },
    { targets: ['Face', 'Vertex', 'Edge'] }, { targets: ['Vertex', 'Face', 'Edge'] },
  ], 'Vertex przyciąga do wierzchołków, Edge do krawędzi, a Face do powierzchni ścian.'),
  choice(3, 'snap-vertex-purpose', 'Chcesz zetknąć obiekt dokładnie z narożnikiem innej bryły. Który cel przyciągania wybierzesz?', [
    'Vertex', 'Edge', 'Face', 'Grid',
  ], 'Vertex przyciąga do wierzchołka siatki najbliższego kursora, gdy znajdziesz się dostatecznie blisko.'),
  choice(3, 'snap-edge-purpose', 'Chcesz ustawić obiekt w dowolnym miejscu wzdłuż krawędzi. Który tryb na to pozwala?', [
    'Edge', 'Vertex', 'Edge Center', 'Increment',
  ], 'Edge przyciąga do punktu na krawędzi najbliższego wskaźnikowi. Edge Center celuje w jej środek.'),
  choice(3, 'snap-face-purpose', 'Chcesz postawić detal w wybranym miejscu na górnej ścianie podstawy. Który tryb pozwala wskazać punkt na tej powierzchni?', [
    'Face', 'Vertex', 'Edge', 'Increment',
  ], 'Face przyciąga do miejsca na powierzchni pod kursorem. Kursorem możesz wskazać punkt wewnątrz ściany.'),
  choice(3, 'snap-modifiers', 'Snap jest włączony. Co się stanie podczas przesuwania, gdy przytrzymasz Ctrl?', [
    'Przyciąganie wyłączy się na czas trzymania Ctrl', 'Przyciąganie wyłączy się aż do ponownego użycia magnesu',
    'Obiekt zacznie poruszać się wolniej', 'Snap zmieni typ na Vertex',
  ], 'Ctrl chwilowo odwraca stan Snap. Gdy magnes jest włączony, Ctrl chwilowo wyłącza przyciąganie. Gdy jest wyłączony, Ctrl chwilowo je włącza.'),
  choice(3, 'snap-precision-shift', 'Co daje przytrzymanie Shift przy przesuwaniu myszą?', [
    'Ten sam ruch myszy przesuwa obiekt o mniejszą odległość', 'Na stałe wyłącza przyciąganie',
    'Zablokuje przesuwanie wzdłuż osi Z', 'Przyciąga obiekt do najbliższego wierzchołka',
  ], 'Shift spowalnia reakcję na ruch myszy, dzięki czemu łatwiej precyzyjnie ustawić obiekt.'),
  choice(3, 'snap-toggle-shortcut', 'Który skrót przełącza magnes Snap w nagłówku Viewportu?', [
    'Shift + Tab', 'Tab', 'Alt + Z', 'Ctrl + Tab',
  ], 'Shift + Tab włącza lub wyłącza Snap. Ikona magnesu pokazuje jego aktualny stan.'),
  choice(3, 'snap-relative-increment', 'Kostka zaczyna na X = 0,35. Przesuwasz ją w dodatnim kierunku X o jeden krok Increment równy 1. Gdzie się zatrzyma?', [
    'Na X = 1,35', 'Na X = 1', 'Na X = 0,65', 'Na X = 2',
  ], 'Increment odmierza kroki od pozycji startowej. Absolute Increment Snap wyrównuje ruch do siatki widoku.'),
  choice(3, 'snap-absolute-increment', 'Kostka startuje między liniami siatki. Jak ustawić Increment, żeby jej punkt odniesienia trafiał na linie siatki?', [
    'Włączyć Absolute Increment Snap', 'Przytrzymać Shift przez cały ruch',
    'Wybrać Vertex i najechać na linię siatki', 'Przełączyć orientację na Local',
  ], 'Absolute Increment Snap wyrównuje wynik do siatki. Zwykły Increment odmierza kroki od pozycji początkowej. Osobny tryb Grid celuje w punkt siatki przy wskaźniku.'),
  sceneQuestion(3, 'snap-increment', 'Włącz Snap i przesuń kostkę myszą o jeden krok Increment w dodatnim kierunku osi X.',
    'Włącz magnes lub naciśnij Shift + Tab. Użyj G, X, przesuń kostkę o jeden krok i zatwierdź. W tym widoku krok wynosi 1 jednostkę.'),
  sceneQuestion(3, 'snap-vertex', 'Przyciągnij małą kostkę do wierzchołka większej bryły, używając Vertex.',
    'Wybierz Vertex w menu obok magnesu i włącz Snap. Naciśnij G, najedź na widoczny narożnik większej bryły i zatwierdź.'),
  sceneQuestion(3, 'snap-edge', 'Przyciągnij małą kostkę do dowolnego miejsca na krawędzi większej bryły, używając Edge.',
    'Wybierz Edge w menu obok magnesu i włącz Snap. Naciśnij G, najedź na widoczną krawędź i zatwierdź.'),
  sceneQuestion(3, 'snap-face', 'Przyciągnij małą kostkę do powierzchni większej bryły, używając Face.',
    'Wybierz Face w menu obok magnesu i włącz Snap. Naciśnij G, wskaż punkt na widocznej ścianie większej bryły i zatwierdź.'),
] }

export default topic
