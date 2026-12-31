import type { CourseTopic } from '../../../../types'
import { choice, questionBase } from '../../../../question-authoring'
import type { Question, Region } from '../../../../../quiz/question'

const regions: Record<Region, string> = {
  viewport: '3D Viewport', outliner: 'Outliner', properties: 'Properties', timeline: 'Timeline', workspaces: 'Workspaces',
}

const topic: CourseTopic = { number: 3, title: 'Interfejs Blendera', questions: [
  { ...choice(1, 'ui-viewport', 'W którym obszarze możesz obrócić widok sceny myszą, a potem kliknąć kostkę, żeby ją zaznaczyć?', [
    '3D Viewport', 'Outliner', 'Properties', 'Timeline',
  ], '3D Viewport pokazuje scenę. W nim obracasz widok i zaznaczasz obiekty bezpośrednio na scenie.'), repeatOf: 'l01-viewport' },
  choice(1, 'ui-outliner', 'Kamera jest poza bieżącym kadrem. Gdzie znajdziesz ją po nazwie na liście obiektów i kolekcji?', [
    'Outliner', '3D Viewport', 'Properties', 'Asset Browser',
  ], 'Outliner pokazuje hierarchię sceny i pozwala zaznaczyć obiekt po nazwie, także poza kadrem.'),
  choice(1, 'ui-properties', 'Chcesz zmienić ustawienia renderowania bieżącej sceny. W którym edytorze znajdziesz kartę Render?', [
    'Properties', 'Outliner', '3D Viewport', 'Timeline',
  ], 'Properties zawiera karty z ustawieniami sceny, renderu i obiektów.'),
  choice(1, 'ui-timeline', 'Który edytor w domyślnym układzie Layout ma przyciski odtwarzania i pozwala przejść do wybranej klatki?', [
    'Timeline', 'Properties', 'Outliner', '3D Viewport',
  ], 'Timeline służy do odtwarzania animacji i przechodzenia do konkretnej klatki.'),
  choice(1, 'ui-workspaces', 'Przełączasz zakładkę Layout na Modeling. Co w ten sposób zmieniasz?', [
    'Układ edytorów i narzędzi', 'Zestaw obiektów w aktywnej scenie',
    'Widoczność kolekcji w warstwie widoku', 'Sposób renderowania materiałów',
  ], 'Zakładki Workspaces przełączają układ pracy, np. z Layout na Modeling. Otwarty projekt i scena pozostają te same.'),
  ...(Object.entries(regions) as [Region, string][]).map(([target, name]): Question => ({
    ...questionBase(1, `find-${target}`, `Wskaż ${name} na schemacie interfejsu.`,
      { viewport: '3D Viewport zajmuje główny obszar ze sceną.', outliner: 'Outliner to lista obiektów po prawej u góry.', properties: 'Properties mieści się po prawej pod Outlinerem.', timeline: 'Timeline biegnie pod głównym widokiem.', workspaces: 'Workspaces to pasek zakładek u góry.' }[target]),
    kind: 'region', target,
  })),
] }

export default topic
