import type { CourseTopic } from '../../../../types'
import { choice, sceneQuestion } from '../../../../question-authoring'

const topic: CourseTopic = { number: 8, title: 'Duplikowanie i rozmieszczanie obiektów', questions: [
  choice(3, 'duplicate-spacing', 'Dwie płyty mają po 4 cm grubości. Ich środki są oddalone o 60 cm. Ile wolnego miejsca jest między płytami?', [
    '56 cm', '60 cm', '52 cm', '64 cm',
  ], 'Każda płyta zajmuje po 2 cm od środka w stronę szczeliny. Odstęp wynosi 60 − 2 − 2 = 56 cm.'),
  choice(3, 'save-as', 'Który skrót zapisuje projekt jako nowy plik pod inną nazwą lub w innym miejscu?', [
    'Ctrl + Shift + S', 'Ctrl + S', 'Shift + D', 'Ctrl + Z',
  ], 'Ctrl + Shift + S otwiera okno Save As, w którym możesz wybrać nazwę i miejsce zapisu.'),
  choice(3, 'duplicate-start', 'Co możesz zrobić od razu po naciśnięciu Shift + D?', [
    'Wybrać oś i przesunąć zaznaczoną kopię', 'Zatwierdzić zapis projektu w nowym pliku',
    'Zmienić nazwę oryginału w otwartym polu tekstowym', 'Wybrać typ nowego obiektu z menu Add',
  ], 'Shift + D tworzy kopię w położeniu oryginału, zaznacza ją i od razu uruchamia przesuwanie. Możesz natychmiast wybrać oś, np. Z.'),
  choice(3, 'duplicate-mesh', 'Po Shift + D przesuwasz wierzchołek kopii w Edit Mode. Co stanie się z siatką oryginału przy domyślnych ustawieniach?', [
    'Zachowa swój kształt', 'Przesunie się w oryginale ten sam wierzchołek',
    'Cała siatka oryginału przesunie się razem z kopią', 'Geometria oryginału zostanie zastąpiona geometrią kopii',
  ], 'Domyślnie Shift + D kopiuje dane siatki. Duplikat powiązany przez Alt + D korzysta ze wspólnej siatki.'),
  choice(3, 'duplicate-cancel-move', 'Naciskasz Shift + D, a zaraz potem Esc. Gdzie znajduje się kopia?', [
    'W tym samym miejscu co oryginał', 'Kopia zostaje usunięta',
    'W miejscu kursora 3D', 'Jedną jednostkę nad oryginałem',
  ], 'Esc anuluje przesunięcie kopii. Duplikat pozostaje zaznaczony i nakłada się na oryginał.'),
  choice(3, 'duplicate-target-offset', 'Płyta ma Location Z = 0,25 m. Kopia ma trafić na Z = 0,85 m. Jaki ruch wzdłuż Z wpiszesz po Shift + D?', [
    '+0,60 m', '+0,85 m', '−0,60 m', '+0,25 m',
  ], 'Wpisujesz różnicę między położeniem docelowym i początkowym: 0,85 m − 0,25 m = 0,60 m.'),
  sceneQuestion(3, 'duplicate-z', 'Zduplikuj płytę i umieść kopię 0,6 m wyżej wzdłuż osi Z. Wpisz odległość cyframi.',
    'Naciśnij Shift + D, Z, wpisz 0,6 i zatwierdź Enterem. Duplikowanie od razu rozpoczyna przesuwanie kopii.'),
] }

export default topic
