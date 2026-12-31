import type { Question } from '../../../../quiz/question'
import type { Action } from '../../../../simulator/exercises/goals'
import { questionBase } from '../../../question-authoring'

export const actionText: Record<Action, [string, string]> = {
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

const mainTopic: Partial<Record<Action, number>> = {
  orbit: 4, zoom: 4, pan: 4, front: 4, right: 4, top: 4, projection: 4, home: 4, frame: 4,
  select: 5, add: 5, delete: 5, rename: 5, scale: 5, item: 6,
}

export const scene = (section: number, action: Action): Question => {
  if (section === 5 && action === 'scale') return {
    ...questionBase(1, 's5-scale', 'Zwiększ skalę zaznaczonej kostki 1,5 raza (o 50%), wpisując mnożnik cyframi.',
      'Naciśnij S, wpisz 1,5 lub 1.5 i zatwierdź Enterem. W tym zadaniu liczy się wpisany mnożnik.'),
    kind: 'scene', action, numericScale: 1.5,
  }
  const [prompt, explanation] = actionText[action]
  const mainSection = mainTopic[action]
  return {
    ...questionBase(1, `s${section}-${action}`, prompt, explanation), kind: 'scene', action,
    ...(mainSection && mainSection !== section ? { repeatOf: `l01-s${mainSection}-${action}` } : {}),
  }
}
