'use client'

// Общий каркас тренажёра: шапка, статистика, кнопки действий, разбор ответа
import { ReactNode, useEffect } from 'react'
import { ArrowLeft, RotateCcw, CheckCircle2, XCircle, Flame, Target, Lightbulb } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { TrainerId, useStats, accuracy } from '@/store/stats'
import { cn } from '@/lib/utils'

export interface TrainerShellProps {
  title: string
  subtitle: string
  trainerId?: TrainerId
  onBack: () => void
  children: ReactNode
  accent?: string
}

export function TrainerShell({ title, subtitle, trainerId, onBack, children }: TrainerShellProps) {
  const stats = useStats((s) => (trainerId ? s.stats[trainerId] : null))
  const lifetime = stats ? accuracy(stats.correct, stats.attempts) : null
  const session = stats ? accuracy(stats.sessionCorrect, stats.sessionAttempts) : null

  // сессия = с момента входа в тренажёр: сбрасываем счётчики при открытии,
  // иначе «Сессия» неотличима от пожизненной «Всего»
  const tidRef = trainerId
  useEffect(() => {
    if (tidRef) useStats.getState().resetSession(tidRef)
  }, [tidRef])

  return (
    <div className="w-full max-w-3xl mx-auto px-4 pb-10 pt-4 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={onBack} className="text-stone-300 hover:text-white hover:bg-stone-800/60">
          <ArrowLeft className="w-4 h-4" /> Меню
        </Button>
        {stats !== null && (
          <div className="flex items-center gap-3 text-xs">
            <span className="flex items-center gap-1 text-emerald-400">
              <Target className="w-3.5 h-3.5" />
              Сессия: {session === null ? 'новая' : `${session}%`}
            </span>
            <span className="flex items-center gap-1 text-stone-400">
              <Flame className="w-3.5 h-3.5" />
              Всего: {lifetime === null ? '—' : `${lifetime}%`} ({stats ? stats.attempts : 0})
            </span>
            {stats !== null && stats.hints > 0 && (
              <span className="flex items-center gap-1 text-warn">
                <Lightbulb className="w-3.5 h-3.5" />
                Подсказки: {stats.hints}
              </span>
            )}
          </div>
        )}
      </div>

      <div>
        <h1 className="text-2xl sm:text-3xl font-light text-stone-50">{title}</h1>
        <p className="text-sm text-stone-400">{subtitle}</p>
      </div>

      {children}
    </div>
  )
}

export interface FeedbackProps {
  correct: boolean
  headline: string
  explanation: string
  detail?: string[]
  onNext: () => void
  nextLabel?: string
  /** Второе действие (например, «новая раздача» при продолжении текущей) */
  secondary?: { label: string; onClick: () => void }
}

export function Feedback({ correct, headline, explanation, detail, onNext, nextLabel = 'Далее', secondary }: FeedbackProps) {
  return (
    <Card className={cn(
      'border-2',
      correct ? 'border-emerald-600/60 bg-emerald-950/30' : 'border-red-600/60 bg-red-950/30',
    )}>
      <CardContent className="p-4 sm:p-5 flex flex-col gap-3">
        <div className={cn('flex items-center gap-2 font-normal text-lg', correct ? 'text-emerald-400' : 'text-red-400')}>
          {correct ? <CheckCircle2 className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
          {headline}
        </div>
        <p className="text-sm text-stone-200">{explanation}</p>
        {detail && detail.length > 0 && (
          <ul className="text-xs text-stone-400 flex flex-col gap-1 list-disc pl-4">
            {detail.map((d, i) => <li key={i}>{d}</li>)}
          </ul>
        )}
        {secondary ? (
          <div
            className="sticky bottom-0 z-20 -mx-4 sm:-mx-5 px-4 sm:px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-background via-background/90 to-transparent rounded-b-lg flex flex-col sm:flex-row gap-2 mt-1"
          >
            <Button onClick={onNext} className="bg-emerald-600 text-white hover:bg-emerald-500 flex-1">
              <RotateCcw className="w-4 h-4" /> {nextLabel}
            </Button>
            <Button
              onClick={secondary.onClick}
              variant="outline"
              className="border-stone-600 bg-stone-800/60 text-stone-200 hover:bg-stone-700 hover:text-white flex-1"
            >
              {secondary.label}
            </Button>
          </div>
        ) : (
          <div
            className="sticky bottom-0 z-20 -mx-4 sm:-mx-5 px-4 sm:px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-background via-background/90 to-transparent rounded-b-lg mt-1"
          >
            <Button onClick={onNext} className="bg-emerald-600 text-white hover:bg-emerald-500 w-full sm:w-auto">
              <RotateCcw className="w-4 h-4" /> {nextLabel}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

/** Карточка-сценарий вопроса: паддинги 16px мобила / 24px десктоп */
export function ScenarioCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <Card className={cn('border-border bg-gradient-to-b from-card-soft/70 to-card/95 shadow-lg shadow-black/30 py-0 gap-0', className)}>
      <CardContent className="p-4 sm:p-6 flex flex-col gap-4">{children}</CardContent>
    </Card>
  )
}

/** Панель точности по типам задач (математика — виды, аутсы — сценарии) */
export interface KindStatRow {
  key: string
  label: string
  stat?: { attempts: number; correct: number }
}

export function KindStatsPanel({ rows, title = 'Точность по типам задач' }: { rows: KindStatRow[]; title?: string }) {
  const withData = rows.filter((r) => r.stat && r.stat.attempts > 0)
  if (withData.length === 0) return null
  return (
    <div className="rounded-lg border border-stone-700/70 bg-stone-900/70 p-3 flex flex-col gap-1.5">
      <p className="text-xs font-normal text-stone-200">{title}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
        {rows
          .filter((r) => r.stat && r.stat.attempts > 0)
          .map((r) => {
            const acc = accuracy(r.stat!.correct, r.stat!.attempts)
            return (
              <div key={r.key} className="flex items-center justify-between gap-2 text-xs">
                <span className="text-stone-400 truncate">{r.label}</span>
                <span className="flex items-center gap-1.5 shrink-0">
                  <span className="text-stone-500">{r.stat!.attempts} отв.</span>
                  <span className={cn('font-normal w-11 text-right', acc! >= 70 ? 'text-emerald-400' : acc! >= 50 ? 'text-amber-400' : 'text-red-400')}>
                    {acc}%
                  </span>
                </span>
              </div>
            )
          })}
      </div>
    </div>
  )
}
