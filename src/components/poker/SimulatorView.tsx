'use client'

// Симулятор покерных решений Holdem: префлоп и постфлоп сценарии.
// Тренировка: после ответа — разбор с эквити и диапазонами.
// Экзамен: серия раздач без подсказок; после каждого ответа сразу виден
// вердикт и правильный ответ, в конце — оценка и полный разбор всех ответов.
import { useState } from 'react'
import { GraduationCap, CheckCircle2, XCircle, ChevronRight, Flag } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { PlayingCard, CardRow } from './PlayingCard'
import { TrainerShell, Feedback, ScenarioCard } from './TrainerShell'
import { useStats } from '@/store/stats'
import {
  SimAction, SimScenarioBase, SimExamLength,
  genSimScenario, genSimExam, isSimActionCorrect,
} from '@/lib/poker/training'
import { POSITION_NAMES_RU } from '@/lib/poker/ranges'
import { cn } from '@/lib/utils'

const META = {
  title: 'Симулятор Holdem',
  subtitle: 'Принимайте решения, как за реальным столом',
}

const EXAM_LENGTHS: SimExamLength[] = [5, 10, 20]

type ExamState = 'idle' | 'question' | 'results'

/** Оценка за экзамен по проценту верных решений. */
function examGrade(pct: number): { label: string; className: string } {
  if (pct >= 90) return { label: 'Отлично', className: 'text-gold' }
  if (pct >= 70) return { label: 'Хорошо', className: 'text-amber-300' }
  if (pct >= 50) return { label: 'Удовлетворительно', className: 'text-orange-400' }
  return { label: 'Нужно повторить материал', className: 'text-red-400' }
}

function boardStreetLabel(n: number): string {
  return n === 3 ? 'Флоп' : n === 4 ? 'Терн' : 'Ривер'
}

/** Короткая подпись типа вопроса (бейдж + разбор экзамена). */
function kindBadgeLabel(sc: SimScenarioBase): string {
  if (sc.kind === 'open') return 'Префлоп · открытие'
  if (sc.kind === 'vsRaise') return 'Префлоп · против рейза'
  return `Постфлоп · ${boardStreetLabel(sc.board!.length).toLowerCase()}`
}

const ACTION_RU: Record<SimAction, string> = {
  raise: 'рейз',
  call: 'колл',
  fold: 'фолд',
}

/** Подпись для строки «Правильный ответ» в разборе: с микс-альтернативой, если она есть. */
function correctAnswerText(sc: SimScenarioBase): string {
  const main = ACTION_RU[sc.correctAction]
  if (sc.altAction === undefined) return main
  const freq = sc.altFreq !== undefined ? ` ~${sc.altFreq}%` : ''
  return `${main} (допустим и ${ACTION_RU[sc.altAction]}${freq})`
}

export function SimulatorView({ onBack }: { onBack: () => void }) {
  const record = useStats((s) => s.recordAnswer)
  const recordExam = useStats((s) => s.recordExam)
  const trainerId = 'sim'
  const trainerStats = useStats((s) => s.stats[trainerId])

  const [scenario, setScenario] = useState<SimScenarioBase | null>(null)
  const [answered, setAnswered] = useState<SimAction | null>(null)

  // состояние экзамена
  const [examState, setExamState] = useState<ExamState>('idle')
  const [examQueue, setExamQueue] = useState<SimScenarioBase[]>([])
  const [examIndex, setExamIndex] = useState(0)
  const [examAnswers, setExamAnswers] = useState<(SimAction | null)[]>([])
  const [examLen, setExamLen] = useState<SimExamLength>(10)

  function next() {
    setScenario(genSimScenario())
    setAnswered(null)
  }

  function answer(a: SimAction) {
    if (!scenario || answered) return
    setAnswered(a)
    // микс-альтернатива с частотой ≥ 25% тоже засчитывается
    record(trainerId, isSimActionCorrect(scenario, a))
  }

  // --- экзамен ---

  function startExam() {
    const q = genSimExam(examLen)
    setExamQueue(q)
    setExamAnswers(new Array(q.length).fill(null) as (SimAction | null)[])
    setExamIndex(0)
    setExamState('question')
    setScenario(null)
    setAnswered(null)
    window.scrollTo({ top: 0 })
  }

  function examAnswer(a: SimAction) {
    const sc = examQueue[examIndex]
    if (examState !== 'question' || !sc || examAnswers[examIndex] !== null) return
    const na = examAnswers.slice()
    na[examIndex] = a
    setExamAnswers(na)
    // в экзамене подсказок нет — каждый ответ идёт в статистику (микс-альтернатива тоже)
    record(trainerId, isSimActionCorrect(sc, a))
  }

  function examNext() {
    if (examIndex + 1 >= examQueue.length) {
      let correctN = 0
      examQueue.forEach((sc, i) => {
        if (isSimActionCorrect(sc, examAnswers[i])) correctN++
      })
      recordExam(trainerId, correctN, examQueue.length)
      setExamState('results')
      window.scrollTo({ top: 0 })
    } else {
      setExamIndex(examIndex + 1)
    }
  }

  function exitExam() {
    setExamState('idle')
    setExamQueue([])
    setExamAnswers([])
    setExamIndex(0)
    setScenario(null)
    setAnswered(null)
    window.scrollTo({ top: 0 })
  }

  // --- общие блоки сценария (тренировка и вопросы экзамена) ---

  const scenarioBody = (sc: SimScenarioBase) => {
    const isPostflop = sc.kind === 'postflop'

    return (
      <>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge variant="outline" className="border-gold/50 text-gold">
            {sc.kind === 'open' ? 'Префлоп · открытие' : sc.kind === 'vsRaise' ? 'Префлоп · против рейза' : 'Постфлоп'}
          </Badge>
          {sc.kind !== 'postflop' && (
            <Badge variant="outline" className="border-stone-600 text-stone-300">
              {POSITION_NAMES_RU[sc.position]}
            </Badge>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <span className="text-xs text-stone-400 w-16">Ваши карты</span>
            <CardRow cards={sc.hero} size="md" />
          </div>
          {isPostflop && sc.board && (
            <div className="flex items-center gap-3">
              <span className="text-xs text-stone-400 w-16">Доска</span>
              <CardRow cards={sc.board} size="md" />
              <span className="text-xs text-stone-500">{boardStreetLabel(sc.board.length)}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-stone-300">
          <span>Банк: <b className="text-stone-100">{sc.pot} bb</b></span>
          {sc.bet > 0 && <span>Нужно уравнять: <b className="text-stone-100">{sc.bet} bb</b></span>}
          <span>Стек: <b>{sc.stack} bb</b></span>
        </div>

        <p className="text-sm text-stone-100 font-medium">{sc.prompt}</p>
      </>
    )
  }

  const actionButtons = (sc: SimScenarioBase, onAnswer: (a: SimAction) => void) => (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="outline"
        onClick={() => onAnswer('fold')}
        className="border-stone-600 bg-stone-800/60 text-stone-100 hover:bg-stone-700 hover:text-white"
      >
        {sc.actionLabels.fold}
      </Button>
      {sc.actionLabels.call && (
        <Button
          onClick={() => onAnswer('call')}
          className="bg-call/90 text-stone-950 hover:bg-call"
        >
          {sc.actionLabels.call}
        </Button>
      )}
      {/* рейз доступен, только если ставка меньше стека (иначе — колл/фолд, как в движке) */}
      {sc.bet < sc.stack && (
        <Button onClick={() => onAnswer('raise')} className="bg-gold text-stone-950 hover:bg-gold/90">
          {sc.actionLabels.raise}
        </Button>
      )}
    </div>
  )

  // --- экран вопроса экзамена ---

  if (examState === 'question') {
    const sc = examQueue[examIndex]
    if (!sc) return null
    const given = examAnswers[examIndex] ?? null
    const isLast = examIndex + 1 >= examQueue.length
    const answeredCount = examAnswers.filter((x) => x !== null).length
    // баланс верных/неверных — для прогресс-бара (золото/серебро)
    let okCount = 0
    examAnswers.forEach((a, i) => {
      if (a !== null && isSimActionCorrect(examQueue[i], a)) okCount++
    })
    const errCount = answeredCount - okCount

    return (
      <TrainerShell title={META.title} subtitle={META.subtitle} trainerId={trainerId} onBack={onBack}>
        <ScenarioCard>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge variant="outline" className="border-gold/50 text-gold gap-1.5">
              <GraduationCap className="w-3.5 h-3.5" />
              Экзамен
            </Badge>
            <span className="text-stone-400">
              Вопрос {examIndex + 1} из {examQueue.length} · {kindBadgeLabel(sc).toLowerCase()}
            </span>
          </div>

          {/* прогресс: золото — верные ответы, серебро — ошибки */}
          <div className="flex flex-col gap-1">
            <div className="flex h-1.5 rounded-full bg-stone-800 overflow-hidden">
              <div className="h-full bg-gold transition-all" style={{ width: `${(okCount / examQueue.length) * 100}%` }} />
              <div className="h-full bg-call transition-all" style={{ width: `${(errCount / examQueue.length) * 100}%` }} />
            </div>
            {answeredCount > 0 && (
              <p className="text-xs text-stone-500">
                Верно: <b className="font-normal text-gold">{okCount}</b> · Ошибок: <b className="font-normal text-call">{errCount}</b>
              </p>
            )}
          </div>

          {scenarioBody(sc)}

          {given === null ? (
            <>
              {actionButtons(sc, examAnswer)}
              <Button
                variant="ghost"
                size="sm"
                onClick={exitExam}
                className="text-stone-500 hover:text-stone-300 hover:bg-stone-800/70 h-8 w-fit px-2 gap-1.5"
              >
                <Flag className="w-3.5 h-3.5" />
                Прервать экзамен
              </Button>
            </>
          ) : (
            (() => {
              const ok = isSimActionCorrect(sc, given)
              return (
                <div className={cn(
                  'flex flex-col gap-2 rounded-lg border p-3',
                  ok ? 'border-stone-800 bg-stone-900/60' : 'border-red-900/50 bg-red-950/20',
                )}>
                  {/* ответ виден сразу: вердикт, правильный ответ и разбор — как на тренировке */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                    <span className={cn('flex items-center gap-1.5 text-sm font-medium', ok ? 'text-gold' : 'text-red-400')}>
                      {ok ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                      {ok ? 'Верно!' : 'Ошибка'}
                    </span>
                    <span className="text-stone-500">
                      Правильный ответ: <b className="font-normal text-stone-100">{correctAnswerText(sc)}</b>
                    </span>
                    <span className="text-stone-500">
                      Ваш ответ: <b className={cn('font-normal', ok ? 'text-gold/80' : 'text-red-300')}>{ACTION_RU[given]}</b>
                    </span>
                  </div>
                  <p className="text-xs text-stone-400">{sc.explanation}</p>
                  <div className="flex justify-end">
                    <Button onClick={examNext} className="bg-gold text-stone-950 hover:bg-gold/90 h-8 shrink-0">
                      {isLast ? 'К результатам' : 'Следующий вопрос'}
                      <ChevronRight className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              )
            })()
          )}
        </ScenarioCard>
      </TrainerShell>
    )
  }

  // --- экран результатов экзамена ---

  if (examState === 'results') {
    const total = examQueue.length
    let correctN = 0
    examQueue.forEach((sc, i) => {
      if (isSimActionCorrect(sc, examAnswers[i])) correctN++
    })
    const pct = total > 0 ? Math.round((correctN / total) * 100) : 0
    const grade = examGrade(pct)
    const wrong = total - correctN

    return (
      <TrainerShell title={META.title} subtitle={META.subtitle} trainerId={trainerId} onBack={onBack}>
        <ScenarioCard>
          <div className="flex items-center gap-2 text-sm text-stone-100">
            <GraduationCap className="w-5 h-5 text-gold" />
            Экзамен завершён
          </div>

          <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
            <div>
              <p className="text-4xl text-stone-50 font-light">{correctN} / {total}</p>
              <p className="text-xs text-stone-400">верных решений</p>
            </div>
            <div>
              <p className="text-4xl text-stone-50 font-light">{pct}%</p>
              <p className={cn('text-sm', grade.className)}>{grade.label}</p>
            </div>
          </div>

          <div className="h-2 rounded-full bg-stone-800 overflow-hidden">
            <div className={cn('h-full transition-all', pct >= 50 ? 'bg-gold' : 'bg-red-600')} style={{ width: `${pct}%` }} />
          </div>

          <p className="text-xs text-stone-400">
            Ошибок: {wrong}. {wrong === 0 ? 'Все решения по GTO — идеальный результат.' : 'Разбор ошибок — ниже.'}
          </p>
          {trainerStats && trainerStats.exams > 0 && (
            <p className="text-xs text-stone-500">
              Экзаменов сдано: {trainerStats.exams} · Лучший результат: {trainerStats.examBest}%
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <Button onClick={startExam} className="bg-gold text-stone-950 hover:bg-gold/90">
              Пройти экзамен снова
            </Button>
            <Button
              variant="outline"
              onClick={exitExam}
              className="border-stone-600 bg-stone-800/60 text-stone-100 hover:bg-stone-700 hover:text-white"
            >
              Вернуться к тренировке
            </Button>
          </div>
        </ScenarioCard>

        <Card className="border-stone-800 bg-stone-900/40">
          <CardContent className="p-4 flex flex-col gap-3">
            <h3 className="text-sm font-normal text-stone-100">Разбор ответов</h3>
            <div className="flex flex-col gap-2">
              {examQueue.map((sc, i) => {
                const given = examAnswers[i] ?? null
                const ok = isSimActionCorrect(sc, given)
                return (
                  <div
                    key={i}
                    className={cn(
                      'rounded-lg border p-3 flex flex-col gap-2',
                      ok ? 'border-stone-800 bg-stone-900/40' : 'border-red-900/50 bg-red-950/20',
                    )}
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs text-stone-500 w-6 shrink-0">{i + 1}.</span>
                      {ok
                        ? <CheckCircle2 className="w-4 h-4 text-gold shrink-0" />
                        : <XCircle className="w-4 h-4 text-red-400 shrink-0" />}
                      <Badge variant="outline" className="border-stone-700 text-stone-400">
                        {kindBadgeLabel(sc)}
                      </Badge>
                      {sc.kind !== 'postflop' && (
                        <Badge variant="outline" className="border-stone-700 text-stone-400">
                          {POSITION_NAMES_RU[sc.position]}
                        </Badge>
                      )}
                      <CardRow cards={sc.hero} size="sm" className="ml-1" />
                      {sc.board && <CardRow cards={sc.board} size="xs" className="ml-2" />}
                    </div>
                    {/* правильный ответ виден сразу — у каждого вопроса */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs pl-8">
                      <span className="text-stone-500">
                        Правильный ответ: <b className="font-normal text-stone-100">{correctAnswerText(sc)}</b>
                      </span>
                      <span className="text-stone-500">
                        Ваш ответ: <b className={cn('font-normal', ok ? 'text-gold/80' : 'text-red-300')}>{given ? ACTION_RU[given] : '—'}</b>
                      </span>
                    </div>
                    {!ok && <p className="text-xs text-stone-400 pl-8">{sc.explanation}</p>}
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      </TrainerShell>
    )
  }

  // --- тренировка: интро-экран ---

  if (!scenario) {
    return (
      <TrainerShell title={META.title} subtitle={META.subtitle} trainerId={trainerId} onBack={onBack}>
        <ScenarioCard>
          <p className="text-sm text-stone-300">
            Тренируйте решения на префлопе и постфлопе: открытие рейза, защита против рейза, коллы по пот-оддсам.
            После каждого ответа — подробный разбор с эквити и диапазонами.
          </p>
          <ul className="text-xs text-stone-400 list-disc pl-4 flex flex-col gap-1">
            <li>Префлоп — открытие по GTO-чартам позиции (стол 6-max)</li>
            <li>Префлоп — защита против рейза по частотам GTO: смешанные стратегии засчитываются по основному действию (второе с частотой ≥ 25% тоже)</li>
            <li>Постфлоп — эквити против диапазона топ-30% и пот-оддсы: колл прибылен, если эквити выше требуемых</li>
            <li>Режим экзамена: серия раздач без подсказок; верное решение видно сразу после ответа — в конце оценка и полный разбор</li>
          </ul>
          <Button onClick={next} className="bg-gold text-stone-950 hover:bg-gold/90">
            Начать сессию
          </Button>

          <div className="rounded-lg border border-stone-800 bg-neutral-900/60 p-4 flex flex-col gap-3">
            <div className="flex items-center gap-2 text-sm text-stone-100">
              <GraduationCap className="w-4 h-4 text-gold" />
              Режим экзамена
            </div>
            <p className="text-xs text-stone-400">
              Серия раздач без подсказок: после каждого ответа сразу видно верное решение и
              разбор, в конце — оценка и сводка всех ответов. Постфлоп — флоп, терн и ривер
              поровну. Ответы экзамена идут в общую статистику.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-stone-400">Длина экзамена:</span>
              {EXAM_LENGTHS.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setExamLen(n)}
                  className={cn(
                    'px-3 py-1.5 rounded-md text-xs border transition-colors min-h-[32px]',
                    examLen === n
                      ? 'border-gold text-gold/80 bg-gold/15'
                      : 'border-stone-700 text-stone-400 hover:bg-stone-800/60 hover:text-stone-200',
                  )}
                >
                  {n} вопросов
                </button>
              ))}
            </div>
            <Button
              onClick={startExam}
              variant="outline"
              className="border-gold text-gold/80 hover:bg-gold/15 hover:text-gold/70 w-fit"
            >
              Начать экзамен
              <ChevronRight className="w-4 h-4" />
            </Button>
            {trainerStats && trainerStats.exams > 0 && (
              <p className="text-xs text-stone-500">
                Экзаменов сдано: {trainerStats.exams} · Лучший результат: {trainerStats.examBest}%
              </p>
            )}
          </div>
        </ScenarioCard>
      </TrainerShell>
    )
  }

  // --- тренировка: вопрос и разбор ---

  const correct = isSimActionCorrect(scenario, answered)

  return (
    <TrainerShell title={META.title} subtitle={META.subtitle} trainerId={trainerId} onBack={onBack}>
      <ScenarioCard>
        {scenarioBody(scenario)}

        {!answered && actionButtons(scenario, answer)}
      </ScenarioCard>

      {answered && (
        <Feedback
          correct={correct}
          headline={correct ? 'Верно!' : 'Ошибка'}
          explanation={scenario.explanation}
          detail={scenario.detail}
          onNext={next}
          nextLabel="Следующая раздача"
        />
      )}
    </TrainerShell>
  )
}
