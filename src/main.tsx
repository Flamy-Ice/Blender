import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'motion/react'
import {
  ArrowLeft, ArrowRight, BookOpen, Check, ChevronRight,
  LayoutGrid, RotateCcw, Trophy, X,
} from 'lucide-react'
import { courseModules, lessonsByNumber, questions } from './course/catalog'
import { wholeLessonQuestions } from './course/lesson-questions'
import { randomizeSession } from './quiz/session'
import type { Question } from './quiz/question'
import { SceneExercise } from './simulator/viewport/scene-exercise'
import { AxisOption, InterfaceExercise, MatchExercise, SnapTargetAnswer } from './quiz/visual-exercises'
import './style.css'

const questionMap = new Map(questions.map(question => [question.id, question]))
const blenderLogo = new URL('./blender-logo.svg', import.meta.url).href
const screenFade = {
  enter: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.22, ease: 'easeOut' as const } },
  exit: { opacity: 0, pointerEvents: 'none' as const, transition: { duration: 0.12, ease: 'easeIn' as const } },
}
const pageFade = {
  ...screenFade,
  exit: (animate: boolean) => animate ? screenFade.exit : { opacity: 1, transition: { duration: 0 } },
}
const backgroundParticles = Array.from({ length: 68 }, (_, index) => ({
  left: `${(index * 41.73 + 3) % 97}%`,
  top: `${(index * 29.17 + 4) % 95}%`,
  animationDelay: `-${(index * 1.43).toFixed(2)}s`,
  animationDuration: `${11 + (index % 7) * 2.5}s`,
}))

type Answer = { id: string; correct: boolean; prompt?: string }
type Result = { name: string; setId: string; answers: Answer[] }
type Progress = { completed: number; last: Result | null; scores: Record<string, Result> }
type Page = 'home' | 'quizzes' | 'session' | 'result'
type CatalogLevel = 'modules' | 'lessons' | 'topics'
type Session = { name: string; setId: string; items: Question[]; attempt?: string }
const emptyProgress: Progress = { completed: 0, last: null, scores: {} }
const storageKey = 'blender-na-pamiec-course-v1'
const modulesWithQuizzes = courseModules.map(module =>
  module.lessons.some(lesson => lesson.topics.some(topic => topic.questions.length > 0)))
function lessonFromSet(setId: string) {
  const match = /^lesson-(\d+)(?:-section-(\d+))?$/.exec(setId)
  return match ? { day: Number(match[1]), section: match[2] ? Number(match[2]) : null } : null
}

function readProgress(): Progress {
  try {
    const saved = localStorage.getItem(storageKey)
    if (!saved) return emptyProgress
    const { completed = 0, last = null, scores = {} } = JSON.parse(saved) as Partial<Progress>
    return { completed, last, scores }
  } catch {
    return emptyProgress
  }
}

function App() {
  const reducedMotion = useReducedMotion()
  const [progress, setProgress] = useState(readProgress)
  const [page, setPage] = useState<Page>('home')
  const [fadePageTransition, setFadePageTransition] = useState(false)
  const [storageError, setStorageError] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [answers, setAnswers] = useState<Answer[]>([])
  const [index, setIndex] = useState(0)
  const [selected, setSelected] = useState<number | null>(null)
  const [selectedModule, setSelectedModule] = useState(0)
  const [catalogLevel, setCatalogLevel] = useState<CatalogLevel>('modules')
  const [focusedLesson, setFocusedLesson] = useState<number | null>(null)
  const [celebrate, setCelebrate] = useState(false)
  const mainRef = useRef<HTMLElement>(null)
  const active = session?.items[index]
  const currentAnswer = answers[index]
  const draftId = `${session?.attempt ?? 'previous'}:${active?.id ?? ''}`
  const activeLesson = session ? lessonFromSet(session.setId) : null
  const activeCourse = activeLesson ? lessonsByNumber.get(activeLesson.day) : undefined
  const activeTopic = active && activeCourse
    ? activeCourse.lesson.topics.find(section => section.questions.some(question => question.id === active.id))
    : undefined
  const result = progress.last

  useLayoutEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(progress)) }
    catch { setStorageError(true) }
  }, [progress])

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (mainRef.current?.dataset.page !== page) return
      if (page === 'session' && mainRef.current?.querySelector('.question')?.getAttribute('data-question-id') !== active?.id) return
      const target = mainRef.current?.querySelector<HTMLElement>('.practice-scene, .catalog-step-title') ?? mainRef.current
      target?.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    })
    return () => cancelAnimationFrame(frame)
  }, [page, index, active?.id])

  useEffect(() => {
    const previous = history.scrollRestoration
    history.scrollRestoration = 'manual'
    return () => { history.scrollRestoration = previous }
  }, [])

  function navigate(next: Page) {
    setFadePageTransition((page === 'home' && next === 'quizzes') || (page === 'quizzes' && next === 'home'))
    if (next === 'quizzes') setCatalogLevel('modules')
    setPage(next)
  }

  function openLesson(day: number | undefined) {
    setFadePageTransition(page === 'session')
    const entry = day === undefined ? undefined : lessonsByNumber.get(day)
    if (entry) {
      setSelectedModule(entry.moduleIndex)
      setFocusedLesson(entry.lesson.number)
      setCatalogLevel(entry.lesson.topics.some(section => section.questions.length) ? 'topics' : 'lessons')
    } else setCatalogLevel('modules')
    setPage('quizzes')
  }

  function start(name: string, setId: string, items: Question[]) {
    if (!items.length) return
    setFadePageTransition(page === 'quizzes')
    setSession({ name, setId, items: randomizeSession(items), attempt: crypto.randomUUID() })
    setAnswers([])
    setIndex(0)
    setSelected(null)
    setPage('session')
  }

  function record(correct: boolean) {
    if (!active || currentAnswer) return
    setAnswers([...answers, {
      id: active.id, correct, prompt: active.prompt,
    }])
  }

  function finishOrNext() {
    if (!session || !currentAnswer) return
    if (index + 1 < session.items.length) {
      setIndex(index + 1)
      setSelected(null)
      return
    }
    const completed = { name: session.name, setId: session.setId, answers }
    setProgress(previous => ({
      ...previous, completed: previous.completed + 1, last: completed,
      scores: { ...previous.scores, [session.setId]: completed },
    }))
    setCelebrate(answers.every(answer => answer.correct))
    setFadePageTransition(false)
    setPage('result')
  }

  function confirm() {
    if (currentAnswer) finishOrNext()
    else if (active?.kind === 'choice' && selected !== null) record(selected === active.answer)
  }

  const resultLesson = result ? lessonFromSet(result.setId) : null
  const resultSections = resultLesson ? lessonsByNumber.get(resultLesson.day)?.lesson.topics : undefined
  const topicIndex = resultSections?.findIndex(section => section.number === resultLesson?.section) ?? -1
  const nextTopic = topicIndex >= 0
    ? resultSections?.find((section, index) => index > topicIndex && section.questions.length > 0)
    : undefined

  function continueLesson() {
    if (!resultLesson?.section) return
    if (nextTopic) start(nextTopic.title, `lesson-${resultLesson.day}-section-${nextTopic.number}`, nextTopic.questions)
    else openLesson(resultLesson.day)
  }

  useEffect(() => {
    if (page !== 'result' && (page !== 'session' || !active)) return
    function onKey(event: KeyboardEvent) {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return
      if (page === 'result') {
        if (event.key !== 'Enter' || event.shiftKey || !nextTopic || mainRef.current?.dataset.page !== 'result') return
        if (event.target instanceof Element && event.target.closest('button, a[href], input, select, textarea, [contenteditable]')) return
        event.preventDefault()
        continueLesson()
        return
      }
      if (mainRef.current?.querySelector('.question')?.getAttribute('data-question-id') !== active?.id) return
      if (event.key === 'Enter' && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault()
        confirm()
      }
      if (active?.kind === 'choice' && !currentAnswer && /^[1-4a-d]$/i.test(event.key)) {
        const option = /^[1-4]$/.test(event.key) ? Number(event.key) - 1 : 'abcd'.indexOf(event.key.toLowerCase())
        if (option >= 0 && option < active.options.length) {
          event.preventDefault()
          setSelected(option)
          mainRef.current?.focus({ preventScroll: true })
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const correctAnswers = result?.answers.filter(answer => answer.correct) ?? []
  const advanceButton = session && <button className="button primary" onClick={finishOrNext}>
    {index + 1 === session.items.length ? 'Zobacz wynik' : 'Następne pytanie'} <ArrowRight size={17} />
  </button>
  const feedback = currentAnswer && active && <div className={`explanation ${currentAnswer.correct ? 'feedback-correct' : 'feedback-incorrect'}`} role="status">
    <strong>{currentAnswer.correct ? <Check size={17} /> : <X size={16} />}{currentAnswer.correct ? 'Zaliczone' : 'Niezaliczone'}</strong>
    <p>{active.explanation}</p>
  </div>
  const previousTopic = topicIndex > 0 ? resultSections?.[topicIndex - 1] : undefined
  const resultTopic = topicIndex >= 0 ? resultSections?.[topicIndex] : undefined
  const resultTitle = resultTopic?.title ?? result?.name
  const retryItems = resultLesson?.section
    ? resultTopic?.questions
    : resultLesson ? wholeLessonQuestions(resultLesson.day) : undefined

  return <MotionConfig reducedMotion="user">
    <div className="shell">
      <div className="bg-particles" aria-hidden="true">
        {backgroundParticles.map((style, index) => <i key={index} style={style} />)}
      </div>
      <header className="topbar">
        <div className="topbar-inner">
          <nav aria-label="Menu główne">
            <button className={`nav-button${page === 'home' ? ' active' : ''}`}
              aria-current={page === 'home' ? 'page' : undefined} onClick={() => navigate('home')}>
              <LayoutGrid size={17} aria-hidden="true" /> Start
            </button>
            <button className={`nav-button nav-blender${page !== 'home' ? ' active' : ''}`}
              aria-current={page === 'quizzes' ? 'page' : undefined} onClick={() => navigate('quizzes')}>
              <img src={blenderLogo} alt="" /> Blender
            </button>
          </nav>
        </div>
      </header>
      <AnimatePresence initial={false} mode="wait" custom={fadePageTransition && !reducedMotion}>
      <motion.main key={page} ref={mainRef} data-page={page} tabIndex={-1}
        className={page === 'session' ? 'quiz-main' : undefined}
        initial={fadePageTransition && !reducedMotion ? 'enter' : false} animate="visible"
        exit="exit" variants={pageFade}
        onAnimationStart={definition => {
          if (definition !== 'visible' || !fadePageTransition || mainRef.current?.dataset.page !== page) return
          const target = mainRef.current?.querySelector<HTMLElement>('.practice-scene, .catalog-step-title') ?? mainRef.current
          target?.focus({ preventScroll: true })
          window.scrollTo(0, 0)
        }}>
        {storageError && <p className="warning" role="status">Przeglądarka zablokowała zapis postępów. Wyniki są dostępne do zamknięcia strony.</p>}

        {page === 'home' && <>
          <section className="hero" aria-labelledby="blender-course-title">
            <div className="hero-content">
              <div className="hero-heading">
                <span className="hero-logo"><img src={blenderLogo} alt="" /></span>
                <h1 id="blender-course-title">Blender</h1>
              </div>
              <button className="button primary" onClick={() => navigate('quizzes')}>Wybór modułów <ArrowRight size={17} aria-hidden="true" /></button>
            </div>
            <div className="hero-art" aria-hidden="true">
              <div className="hero-orbit" />
              <div className="hero-perspective">
                <div className="hero-mesh">
                  {['front', 'back', 'left', 'right', 'top', 'bottom'].map(face => (
                    <div key={face} className={`hero-face hero-face--${face}`} />
                  ))}
                  {['front', 'back', 'left', 'right', 'top', 'bottom'].map(face => (
                    <div key={face} className={`hero-face hero-face--${face} hero-face--core`} />
                  ))}
                </div>
              </div>
            </div>
          </section>
        </>}

        {page === 'quizzes' && <div className="course-catalog">
          <AnimatePresence initial={false} mode="wait">
          <motion.section className="catalog-step" key={catalogLevel}
            initial={reducedMotion ? false : 'enter'} animate={reducedMotion ? { opacity: 1 } : 'visible'} exit={reducedMotion ? undefined : 'exit'}
            variants={screenFade}
            onAnimationStart={definition => {
              if (definition !== 'visible') return
              mainRef.current?.querySelector<HTMLElement>('.catalog-step-title')?.focus({ preventScroll: true })
              window.scrollTo(0, 0)
            }}>
            {catalogLevel === 'modules' ? <>
              <header className="catalog-heading">
                <h1 className="catalog-step-title" tabIndex={-1}>Moduły kursu</h1>
              </header>
              <ol className="catalog-rows">
                {courseModules.map((module, index) => <li key={module.title}>
                  <button className="catalog-row" onClick={() => {
                    setSelectedModule(index)
                    setCatalogLevel('lessons')
                  }}>
                    <span className="catalog-number">{String(index + 1).padStart(2, '0')}</span>
                    <span>{module.title.replace(/^Moduł \d+\.\s*/, '')}</span>
                    {!modulesWithQuizzes[index] && <span className="course-tba">TBA</span>}
                    <ChevronRight className="catalog-arrow" size={17} aria-hidden="true" />
                  </button>
                </li>)}
              </ol>
            </> : catalogLevel === 'lessons' ? <>
              <button className="text-button catalog-back" onClick={() => setCatalogLevel('modules')}>
                <ArrowLeft size={16} aria-hidden="true" /> Wszystkie moduły
              </button>
              <header className="catalog-heading">
                <h1 className="catalog-step-title" tabIndex={-1}><span className="catalog-title-number">{selectedModule + 1}.</span>{' '}
                  {courseModules[selectedModule].title.replace(/^Moduł \d+\.\s*/, '')}</h1>
              </header>
              <ol className="catalog-rows" aria-label="Lekcje" start={courseModules[selectedModule].lessons[0]?.number}>
                {courseModules[selectedModule].lessons.map(({ number: day, title, topics }) => {
                  const available = topics.some(section => section.questions.length > 0)
                  const label = <><span className="catalog-number">{String(day).padStart(2, '0')}</span><span>{title}</span></>
                  return <li key={day}>
                    {available ? <button className="catalog-row" onClick={() => openLesson(day)}>
                      {label}<ChevronRight className="catalog-arrow" size={17} aria-hidden="true" />
                    </button> : <div className="catalog-row catalog-planned">{label}<span className="course-tba">TBA</span></div>}
                  </li>
                })}
              </ol>
            </> : focusedLesson && (() => {
              const entry = lessonsByNumber.get(focusedLesson)?.lesson
              if (!entry) return null
              const { title: lesson, topics: sections } = entry
              const items = wholeLessonQuestions(focusedLesson)
              return <>
                <button className="text-button catalog-back" onClick={() => setCatalogLevel('lessons')}>
                  <ArrowLeft size={16} aria-hidden="true" /> Lekcje
                </button>
                <header className="catalog-heading catalog-topic-heading">
                  <h1 className="catalog-step-title" tabIndex={-1}>{lesson}</h1>
                  <button className="button primary" disabled={!items.length} aria-label={`Rozpocznij quiz: ${lesson}`}
                    onClick={() => start(lesson, `lesson-${focusedLesson}`, items)}>Cała lekcja <ArrowRight size={16} aria-hidden="true" /></button>
                </header>
                <h2 className="catalog-list-title">Tematy</h2>
                <ol className="catalog-rows">
                  {sections.map(section => <li key={section.number}>
                    {section.questions.length ? <button className="catalog-row" aria-label={`Rozpocznij temat: ${section.title}`}
                      onClick={() => start(section.title, `lesson-${focusedLesson}-section-${section.number}`, section.questions)}>
                      <span className="catalog-number">{String(section.number).padStart(2, '0')}</span><span>{section.title}</span>
                      <ArrowRight className="catalog-arrow" size={16} aria-hidden="true" />
                    </button> : <div className="catalog-row catalog-planned">
                      <span className="catalog-number">{String(section.number).padStart(2, '0')}</span>
                      <span>{section.title}</span><span className="course-tba">TBA</span>
                    </div>}
                  </li>)}
                </ol>
              </>
            })()}
          </motion.section>
          </AnimatePresence>
        </div>}

        {page === 'session' && session && active && <div className={`session${active.kind === 'scene' ? ' viewport-session' : ''}`}>
          <header className="quiz-controls">
            <div className="quiz-toolbar">
              <button className="text-button quiz-back" onClick={() => openLesson(activeLesson?.day)}>
                <span className="quiz-back-icon"><ArrowLeft size={15} aria-hidden="true" /></span> Wróć do lekcji
              </button>
              <div className="quiz-context">
                <BookOpen size={17} aria-hidden="true" />
                <div>
                  {activeCourse && <p className="quiz-context-lesson">{activeCourse.lesson.title}</p>}
                  <p className="quiz-context-topic">{activeTopic?.title ?? session.name}</p>
                </div>
              </div>
              <span className="quiz-step" aria-label={`Pytanie ${index + 1} z ${session.items.length}`}>
                {index + 1}<span aria-hidden="true">/</span>{session.items.length}
              </span>
            </div>
            <div className="progress-track" role="progressbar" aria-label="Odpowiedzi w sesji" aria-valuenow={answers.length} aria-valuemax={session.items.length}>
              <motion.div initial={false} animate={{ width: `${answers.length / session.items.length * 100}%` }} transition={{ duration: reducedMotion ? 0 : 0.3 }} />
            </div>
          </header>
          <AnimatePresence initial={false} mode="wait" propagate>
          <motion.section key={active.id} className="panel question" data-question-id={active.id} data-kind={active.kind}
            aria-labelledby="active-question-title"
            initial={reducedMotion ? false : 'enter'} animate={reducedMotion ? { opacity: 1 } : 'visible'}
            exit={reducedMotion ? undefined : 'exit'} variants={screenFade}
            onAnimationStart={definition => {
              if (definition !== 'visible') return
              const target = mainRef.current?.querySelector<HTMLElement>('.practice-scene') ?? mainRef.current
              target?.focus({ preventScroll: true })
              window.scrollTo(0, 0)
            }}>
            {active.kind === 'scene' ? <>
              <header className="workspace-instructions">
                <h1 id="active-question-title">{active.prompt}</h1>
              </header>
              <SceneExercise draftId={draftId} goal={active.action} numericScale={active.numericScale} done={Boolean(currentAnswer)} onComplete={() => record(true)} />
              <footer className="workspace-answer">
                {currentAnswer ? <>{feedback}{advanceButton}</>
                  : <p className="workspace-shortcuts">Najedź na scenę lub kliknij ją, aby korzystać ze skrótów.</p>}
              </footer>
            </> : <>
              <h1 id="active-question-title">{active.prompt}</h1>
              {active.kind === 'choice' && <div className="options" aria-label="Odpowiedzi">{active.options.map((option, optionIndex) => {
                const correct = currentAnswer && optionIndex === active.answer
                const wrongOption = currentAnswer && !currentAnswer.correct && optionIndex === selected
                const illustrated = typeof option !== 'string' && 'targets' in option
                return <button className={`option ${selected === optionIndex ? 'selected' : ''} ${correct ? 'correct' : ''} ${wrongOption ? 'incorrect' : ''}`}
                  key={typeof option === 'string' ? option : (illustrated ? option.targets : option).join('-')}
                  disabled={Boolean(currentAnswer)} aria-pressed={selected === optionIndex} onClick={() => { setSelected(optionIndex); mainRef.current?.focus() }}>
                  <kbd>{optionIndex + 1}</kbd>
                  {typeof option === 'string' ? <span className="option-label">{option}</span>
                    : illustrated ? <SnapTargetAnswer targets={option.targets} /> : <AxisOption colors={option} />}
                  {correct ? <Check size={18} aria-label="Poprawna odpowiedź" /> : wrongOption ? <X size={18} aria-label="Błędna odpowiedź" />
                    : !currentAnswer && <span className="option-marker" aria-hidden="true" />}
                </button>
              })}</div>}
              {active.kind === 'region' && <InterfaceExercise draftId={draftId} target={active.target} done={Boolean(currentAnswer)} onCheck={record} />}
              {active.kind === 'match' && <MatchExercise draftId={draftId} done={Boolean(currentAnswer)} onCheck={record} />}
              <div className={`feedback-reveal${currentAnswer ? ' feedback-open' : ''}`}>
                <div className="feedback-content">{feedback}</div>
              </div>
              {(active.kind === 'choice' || active.kind === 'region' || currentAnswer) && <div className="question-actions quiz-actions">
                {!currentAnswer && (active.kind === 'choice'
                  ? <p className="keyboard-hint"><span><kbd>1</kbd>{'\u2009–\u2009'}<kbd>4</kbd> wybierz</span><span><kbd>Enter</kbd> sprawdź</span></p>
                  : <p className="diagram-hint">Kliknij obszar, aby sprawdzić odpowiedź.</p>)}
                {currentAnswer ? advanceButton : active.kind === 'choice' &&
                  <button className="button primary" disabled={selected === null} onClick={() => { confirm(); mainRef.current?.focus() }}>Sprawdź <ArrowRight size={17} /></button>}
              </div>}
            </>}
          </motion.section>
          </AnimatePresence>
        </div>}

        {page === 'result' && result && <div className="session result-page">
          <nav className="result-toolbar" aria-label="Nawigacja po lekcjach">
            <button className="text-button quiz-back" onClick={() => openLesson(resultLesson?.day)}><ArrowLeft size={17} /> Wróć do lekcji</button>
            <div className="result-toolbar-actions">
              {resultLesson?.section && <button className="text-button quiz-back" disabled={!previousTopic}
                onClick={() => previousTopic && start(previousTopic.title, `lesson-${resultLesson.day}-section-${previousTopic.number}`, previousTopic.questions)}>Poprzedni temat</button>}
              {resultLesson?.section && <button className="text-button quiz-back" onClick={continueLesson}
                aria-keyshortcuts={nextTopic ? 'Enter' : undefined}>
                {nextTopic ? 'Następny temat' : 'Zakończ lekcję'} <ArrowRight size={15} />
              </button>}
              <button className="text-button quiz-back result-retry" disabled={!retryItems?.length}
                onClick={() => retryItems && start(resultTitle ?? result.name, result.setId, retryItems)}><RotateCcw size={15} /> Spróbuj ponownie</button>
            </div>
          </nav>
          <section className={`panel result ${celebrate ? 'celebration' : ''}`}>
            {celebrate && !reducedMotion && <div className="confetti" aria-hidden="true">{Array.from({ length: 16 }, (_, index) => <i key={index} style={{
              '--angle': `${index * 137.5}deg`,
              '--dist': `${80 + (index % 4) * 24}px`,
              animationDelay: `${(index % 5) * 40}ms`,
            } as React.CSSProperties} />)}</div>}
            <header className="result-heading">
              <span className="icon-tile result-trophy"><Trophy size={30} aria-hidden="true" /></span>
              <p className="result-count">{correctAnswers.length}<span> / </span>{result.answers.length}</p>
              <p className="result-label">Zaliczone zadania</p>
              <h1>{resultTitle}</h1>
            </header>
            <div className="progress-track"><div style={{ width: `${correctAnswers.length / Math.max(1, result.answers.length) * 100}%` }} /></div>
            <ul className="result-answers" aria-label="Wyniki poszczególnych zadań">
              {result.answers.map(answer => {
                const question = questionMap.get(answer.id)
                const option = question?.kind === 'choice' ? question.options[question.answer] : undefined
                return <li key={answer.id}>
                  <div>
                    <strong>{answer.prompt ?? question?.prompt ?? 'Zadanie z wcześniejszej wersji quizu'}</strong>
                    {!answer.correct && question && <p className="result-correction">
                      <b>Poprawna odpowiedź</b> {typeof option === 'string' ? option : question.explanation}
                    </p>}
                  </div>
                  <span className={`result-mark ${answer.correct ? 'result-mark-correct' : 'result-mark-incorrect'}`}
                    role="img" aria-label={answer.correct ? 'Zaliczone' : 'Niezaliczone'}>
                    {answer.correct ? <Check size={17} aria-hidden="true" /> : <X size={17} aria-hidden="true" />}
                  </span>
                </li>
              })}
            </ul>
          </section>
        </div>}
      </motion.main>
      </AnimatePresence>
    </div>
  </MotionConfig>
}

createRoot(document.getElementById('root')!).render(<App />)
