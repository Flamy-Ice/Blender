import type { CourseTopic } from '../../../../types'
import { choice, sceneQuestion } from '../../../../question-authoring'

const topic: CourseTopic = { number: 6, title: 'Jednostki i rzeczywiste wymiary', questions: [
  choice(3, 'units-panel', 'Gdzie ustawisz system Metric i sposób wyświetlania długości w Blenderze?', [
    'W Scene Properties → Units', 'W panelu Item → Transform', 'W Object Properties → Dimensions', 'W menu Viewport Shading',
  ], 'Scene Properties → Units zawiera Unit System, Unit Scale i Length. Opcja Meters w polu Length ustawia wyświetlanie długości w metrach.'),
  choice(3, 'metric-unit-scale', 'Ilu metrom odpowiada jedna jednostka Blendera przy ustawieniach Metric i Unit Scale = 1,0?', [
    '1 metrowi', '0,1 metra', '0,01 metra', '100 metrom',
  ], 'Przy Metric i Unit Scale = 1,0 jedna jednostka Blendera odpowiada jednemu metrowi.'),
  sceneQuestion(3, 'set-metric-width', 'Ustaw szerokość bryły na 40 cm w polu Dimensions X w panelu Item.',
    'Otwórz Item klawiszem N, wpisz 0,4 lub 40cm w Dimensions X i zatwierdź Enterem. Obie wartości oznaczają 0,40 m.'),
] }

export default topic
