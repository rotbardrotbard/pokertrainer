'use client'

// Календарь занятий: статистика прохождения упражнений в привязке к дням.
// Тепловая сетка месяца, сводка за месяц, детали выбранного дня и серия занятий.
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, Flame, Info, Trophy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { TrainerId, useStats, accuracy, DayTrainerStat, dayEntryTotals, effectiveStreak } from '@/store/stats'
import { cn } from '@/lib/utils'

// русские подписи режимов — те же названия, что и на главной
const TRAINER_LABELS: Record<TrainerId, string> = {
  sim: 'Симулятор Holdem',
  omahaSim: 'Симулятор Омаха',
  math: 'Математика',
  outs: 'Аутсы и эквити',
  ev: 'EV-тренажёр',
  winner: 'Кто победил? Holdem',
  combo: 'Какая комбинация?',
  omaha: 'Кто победил? Омаха',
  omaha4: 'Кто победил? 4-card Омаха (2 доски)',
  omaha5: 'Кто победил? 5-card Омаха (2 доски)',
  omaha4sim: 'Симулятор 4-card Омаха (2 доски)',
  omaha5sim: 'Симулятор 5-card Омаха (2 доски)',
  ranges: 'Диапазоны префлоп',
}

const MONTHS_RU = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь']
const WEEKDAYS_RU = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function keyOf(y: number, m: number, d: number): string {
  return `${y}-${pad2(m + 1)}-${pad2(d)}`
}

function todayKey(): string {
  const d = new Date()
  return keyOf(d.getFullYear(), d.getMonth(), d.getDate())
}

function parseKey(key: string): { y: number; m: number; d: number } {
  const [y, m, d] = key.split('-').map((x) => parseInt(x, 10))
  return { y, m: m - 1, d }
}

function formatDateRu(sel: { y: number; m: number; d: number }): string {
  const s = new Date(sel.y, sel.m, sel.d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'long' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** Цвет ячейки по числу ответов за день — золотая шкала (5 уровней).
 *  Пустая ячейка светлее фона карточки — иначе карта активности сливается с ней. */
function intensityClass(attempts: number): string {
  if (attempts <= 0) return 'bg-stone-800/70 border-stone-700/50 text-stone-500'
  if (attempts < 5) return 'bg-gold/25 border-gold/40 text-stone-100'
  if (attempts < 15) return 'bg-gold/45 border-gold/55 text-stone-50'
  if (attempts < 30) return 'bg-gold/65 border-gold/75 text-stone-950'
  return 'bg-gold border-gold text-stone-950'
}

interface DayCellInfo {
  d: number
  key: string
  attempts: number
  isToday: boolean
  isFuture: boolean
}

interface YearCell {
  key: string
  d: number
  m: number
  y: number
  attempts: number
  future: boolean
}

export function CalendarView({ onBack }: { onBack: () => void }) {
  const dayLog = useStats((s) => s.dayLog ?? {})
  const streak = useStats((s) => s.streak)
  const bestStreak = useStats((s) => s.bestStreak)
  const lastPlayedDate = useStats((s) => s.lastPlayedDate)
  // общий итог по всем режимам — та же цифра, что на главном экране (для сверки с дневником)
  const totalAttempts = useStats((s) => Object.values(s.stats ?? {}).reduce((a, t) => a + (t?.attempts ?? 0), 0))
  // серия с учётом «протухания»: после пропуска 2+ дней показываем 0, а не устаревшее значение
  const shownStreak = effectiveStreak(streak, lastPlayedDate)

  const now = new Date()
  const [cursor, setCursor] = useState({ y: now.getFullYear(), m: now.getMonth() })
  const [selected, setSelected] = useState<string>(() => todayKey())

  const today = todayKey()
  const isCurrentMonth = cursor.y === now.getFullYear() && cursor.m === now.getMonth()

  // годовая карта открывается на свежих неделях (справа), а не на пустом годе назад
  const yearScrollRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = yearScrollRef.current
    if (el) el.scrollLeft = el.scrollWidth
  }, [])

  function shiftMonth(delta: number) {
    setCursor((c) => {
      const d = new Date(c.y, c.m + delta, 1)
      return { y: d.getFullYear(), m: d.getMonth() }
    })
  }

  // ячейки месяца: неделя начинается с понедельника, края добиваются пустыми
  const cells: DayCellInfo[] = useMemo(() => {
    const lead = (new Date(cursor.y, cursor.m, 1).getDay() + 6) % 7
    const totalDays = new Date(cursor.y, cursor.m + 1, 0).getDate()
    const out: DayCellInfo[] = []
    for (let i = 0; i < lead; i++) out.push({ d: -1, key: '', attempts: 0, isToday: false, isFuture: false })
    for (let d = 1; d <= totalDays; d++) {
      const key = keyOf(cursor.y, cursor.m, d)
      const { attempts } = dayEntryTotals(dayLog[key])
      const isFuture = new Date(cursor.y, cursor.m, d).getTime() > new Date().getTime()
      out.push({ d, key, attempts, isToday: key === today, isFuture })
    }
    while (out.length % 7 !== 0) out.push({ d: -1, key: '', attempts: 0, isToday: false, isFuture: false })
    return out
  }, [dayLog, cursor, today])

  // сводка за показанный месяц
  const monthSummary = useMemo(() => {
    const totalDays = new Date(cursor.y, cursor.m + 1, 0).getDate()
    let attempts = 0
    let correct = 0
    let activeDays = 0
    let best: { day: number; attempts: number } | null = null
    for (let d = 1; d <= totalDays; d++) {
      const { attempts: a, correct: c } = dayEntryTotals(dayLog[keyOf(cursor.y, cursor.m, d)])
      if (a > 0) {
        activeDays++
        attempts += a
        correct += c
        if (!best || a > best.attempts) best = { day: d, attempts: a }
      }
    }
    return { totalDays, attempts, acc: accuracy(correct, attempts), activeDays, best }
  }, [dayLog, cursor])

  const hasAnyData = Object.values(dayLog).some((e) => dayEntryTotals(e).attempts > 0)

  // ——— Годовая тепловая карта (53 недели, как на GitHub): столбцы — недели, строки — дни ———
  const year = useMemo(() => {
    const now = new Date()
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const dow = (today.getDay() + 6) % 7 // 0 = понедельник
    const end = new Date(today)
    end.setDate(today.getDate() + (6 - dow)) // воскресенье текущей недели
    const start = new Date(end)
    start.setDate(end.getDate() - 52 * 7) // 53 столбца-недели
    const mk = (dt: Date): YearCell => {
      const key = keyOf(dt.getFullYear(), dt.getMonth(), dt.getDate())
      const entry = dayLog[key]
      return {
        key,
        d: dt.getDate(),
        m: dt.getMonth(),
        y: dt.getFullYear(),
        attempts: entry ? dayEntryTotals(entry).attempts : 0,
        future: dt.getTime() > today.getTime(),
      }
    }
    const weeks: Array<{ label: string | null; cells: YearCell[] }> = []
    let prevMonth = -1
    let total = 0
    for (let w = 0; w < 53; w++) {
      const cells: YearCell[] = []
      for (let i = 0; i < 7; i++) {
        const dt = new Date(start)
        dt.setDate(start.getDate() + w * 7 + i)
        const c = mk(dt)
        if (!c.future) total += c.attempts
        cells.push(c)
      }
      const monday = new Date(start)
      monday.setDate(start.getDate() + w * 7)
      const label = monday.getMonth() !== prevMonth ? MONTHS_RU[monday.getMonth()] : null
      prevMonth = monday.getMonth()
      weeks.push({ label, cells })
    }
    return { weeks, total }
  }, [dayLog])

  function pickYearDay(c: YearCell) {
    if (c.future) return
    setCursor({ y: c.y, m: c.m })
    setSelected(c.key)
  }

  // детали выбранного дня
  const sel = parseKey(selected)
  const selEntry = dayLog[selected]
  const selTotals = dayEntryTotals(selEntry)
  const selAcc = accuracy(selTotals.correct, selTotals.attempts)
  const selTrainers: [TrainerId, DayTrainerStat][] = selEntry
    ? (Object.entries(selEntry.t) as [TrainerId, DayTrainerStat][])
        .filter(([, v]) => v && v.attempts > 0)
        .sort((a, b) => b[1].attempts - a[1].attempts)
    : []

  return (
    <div className="w-full max-w-3xl mx-auto px-4 pb-10 pt-4 flex flex-col gap-4">
      {/* Шапка */}
      <div className="flex items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={onBack} className="text-stone-300 hover:text-white hover:bg-stone-800/60">
          <ArrowLeft className="w-4 h-4" /> Меню
        </Button>
        <span className="flex items-center gap-1 text-xs text-gold">
          <Flame className="w-3.5 h-3.5" />
          Серия: {shownStreak} дн. · рекорд: {bestStreak} дн.
        </span>
      </div>

      <div>
        <h1 className="text-2xl sm:text-3xl font-light text-stone-50">Календарь занятий</h1>
        <p className="text-sm text-stone-400">Статистика прохождения упражнений по дням: нажмите на день, чтобы увидеть подробности</p>
      </div>

      {/* Годовая тепловая карта */}
      <Card className="border-stone-800 bg-stone-900/50">
        <CardContent className="p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-normal text-stone-100">Активность за год</h2>
            <span className="text-xs text-stone-500">{year.total.toLocaleString('ru-RU')} ответов за 12 месяцев</span>
          </div>
          <div ref={yearScrollRef} className="overflow-x-auto no-scrollbar pb-1">
            <div className="flex flex-col gap-1 min-w-max">
              {/* подписи месяцев над столбцами-недельками */}
              <div className="flex gap-[3px] text-[11px] text-stone-500 leading-none">
                {year.weeks.map((w, i) => (
                  <span key={`l${i}`} className="w-[12px] shrink-0 whitespace-nowrap">{w.label ?? ''}</span>
                ))}
              </div>
              <div className="flex gap-[3px]">
                {year.weeks.map((w, wi) => (
                  <div key={`w${wi}`} className="flex flex-col gap-[3px]">
                    {w.cells.map((c) => (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => pickYearDay(c)}
                        disabled={c.future}
                        className={cn(
                          'w-[12px] h-[12px] rounded-[3px] border shrink-0',
                          c.future ? 'opacity-0 pointer-events-none' : intensityClass(c.attempts),
                          !c.future && c.attempts > 0 && 'hover:ring-1 hover:ring-gold/60',
                          !c.future && c.key === today && 'ring-1 ring-gold/80',
                          !c.future && c.key === selected && 'ring-1 ring-gold',
                        )}
                        title={`${c.d} ${MONTHS_RU[c.m].toLowerCase()} ${c.y}: ${c.attempts === 0 ? 'нет занятий' : `${c.attempts} ответов`}`}
                        aria-label={`${c.d} ${MONTHS_RU[c.m].toLowerCase()}: ${c.attempts === 0 ? 'нет занятий' : `${c.attempts} ответов`}`}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <p className="text-[11px] text-stone-500">Нажмите на день, чтобы открыть его детали в календаре месяца ниже</p>
          <div className="flex items-center justify-end gap-1.5 text-[11px] text-stone-500">
            <span>меньше</span>
            {[0, 3, 8, 20, 40].map((n) => (
              <span key={n} className={cn('w-3 h-3 rounded-sm border', intensityClass(n))} />
            ))}
            <span>больше</span>
          </div>
          {totalAttempts > year.total && (
            <p className="text-[11px] text-stone-500 leading-relaxed">
              Часть ответов накоплена до ведения дневника и в карту не попадает. Всего за всё время:{' '}
              {totalAttempts.toLocaleString('ru-RU')} ответов — та же цифра, что на главном экране.
            </p>
          )}
        </CardContent>
      </Card>

      {!hasAnyData && (
        <Card className="border-stone-800 bg-stone-900/50">
          <CardContent className="p-4 flex items-start gap-3">
            <Info className="w-4 h-4 text-gold mt-0.5 shrink-0" />
            <p className="text-xs text-stone-400 leading-relaxed">
              Дневная статистика копится с момента этого обновления — раньше ответы сохранялись только общими итогами.
              Пройдите любую тренировку, и день закрасится в календаре.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Сетка месяца */}
      <Card className="border-stone-800 bg-stone-900/50">
        <CardContent className="p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <Button
              variant="outline"
              size="sm"
              onClick={() => shiftMonth(-1)}
              aria-label="Предыдущий месяц"
              className="border-stone-600 bg-stone-800/60 text-stone-200 hover:bg-stone-700 px-2"
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <h2 className="text-base font-normal text-stone-100">
              {MONTHS_RU[cursor.m]} {cursor.y}
            </h2>
            <Button
              variant="outline"
              size="sm"
              onClick={() => shiftMonth(1)}
              disabled={isCurrentMonth}
              aria-label="Следующий месяц"
              className="border-stone-600 bg-stone-800/60 text-stone-200 hover:bg-stone-700 px-2 disabled:opacity-30"
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>

          <div className="grid grid-cols-7 gap-1">
            {WEEKDAYS_RU.map((w) => (
              <div key={w} className="text-center text-[11px] text-stone-500 pb-1">{w}</div>
            ))}
            {cells.map((c, i) =>
              c.d < 0 ? (
                <div key={`e${i}`} className="aspect-square rounded-md" />
              ) : (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setSelected(c.key)}
                  aria-label={`${c.d} ${MONTHS_RU[cursor.m].toLowerCase()}: ${c.attempts === 0 ? 'нет занятий' : `${c.attempts} ответов`}`}
                  className={cn(
                    'aspect-square rounded-md border text-xs flex items-center justify-center transition',
                    intensityClass(c.attempts),
                    c.attempts > 0 && 'hover:ring-1 hover:ring-gold/60',
                    c.isToday && 'ring-1 ring-gold/80',
                    selected === c.key && 'ring-2 ring-gold',
                    c.isFuture && 'opacity-40',
                  )}
                >
                  {c.d}
                </button>
              ),
            )}
          </div>

          {/* Легенда */}
          <div className="flex items-center justify-end gap-1.5 text-[11px] text-stone-500">
            <span>меньше</span>
            {[0, 3, 8, 20, 40].map((n) => (
              <span key={n} className={cn('w-3.5 h-3.5 rounded-sm border', intensityClass(n))} />
            ))}
            <span>больше</span>
          </div>
        </CardContent>
      </Card>

      {/* Сводка за месяц */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card className="border-stone-800 bg-stone-900/50">
          <CardContent className="p-3 flex flex-col gap-0.5">
            <span className="text-xl font-normal text-stone-50">{monthSummary.attempts}</span>
            <span className="text-[11px] text-stone-400">ответов за месяц</span>
          </CardContent>
        </Card>
        <Card className="border-stone-800 bg-stone-900/50">
          <CardContent className="p-3 flex flex-col gap-0.5">
            <span className={cn('text-xl font-normal', monthSummary.acc !== null && monthSummary.acc >= 70 ? 'text-gold' : 'text-stone-50')}>
              {monthSummary.acc === null ? '—' : `${monthSummary.acc}%`}
            </span>
            <span className="text-[11px] text-stone-400">точность за месяц</span>
          </CardContent>
        </Card>
        <Card className="border-stone-800 bg-stone-900/50">
          <CardContent className="p-3 flex flex-col gap-0.5">
            <span className="text-xl font-normal text-stone-50">
              {monthSummary.activeDays}<span className="text-sm text-stone-500">/{monthSummary.totalDays}</span>
            </span>
            <span className="text-[11px] text-stone-400">дней с занятиями</span>
          </CardContent>
        </Card>
        <Card className="border-stone-800 bg-stone-900/50">
          <CardContent className="p-3 flex flex-col gap-0.5">
            <span className="text-xl font-normal text-stone-50">
              {monthSummary.best ? monthSummary.best.attempts : '—'}
            </span>
            <span className="text-[11px] text-stone-400">
              {monthSummary.best ? `рекорд дня: ${monthSummary.best.day} число` : 'рекорд дня'}
            </span>
          </CardContent>
        </Card>
      </div>

      {/* Детали выбранного дня */}
      <Card className="border-stone-800 bg-stone-900/50">
        <CardContent className="p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-normal text-stone-100">{formatDateRu(sel)}</h2>
            {selected === today && (
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-gold/15 border border-gold/50 text-gold">сегодня</span>
            )}
          </div>

          {selTotals.attempts === 0 && !selEntry?.exams.length && (
            <p className="text-xs text-stone-500">В этот день занятий не было.</p>
          )}

          {selTotals.attempts > 0 && (
            <>
              <div className="flex items-center gap-3 text-xs">
                <span className="text-stone-300">
                  Ответов: <b className="text-stone-100 font-normal">{selTotals.attempts}</b>
                </span>
                {selAcc !== null && (
                  <span className={cn('font-normal', selAcc >= 70 ? 'text-gold' : selAcc >= 50 ? 'text-amber-400' : 'text-red-400')}>
                    Точность: {selAcc}%
                  </span>
                )}
              </div>
              <div className="flex flex-col gap-1">
                {selTrainers.map(([id, v]) => {
                  const acc = accuracy(v.correct, v.attempts)
                  return (
                    <div key={id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-stone-400 truncate">{TRAINER_LABELS[id]}</span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        <span className="text-stone-500">{v.attempts} отв.</span>
                        <span className={cn('w-11 text-right font-normal', acc !== null && acc >= 70 ? 'text-gold' : acc !== null && acc >= 50 ? 'text-amber-400' : 'text-red-400')}>
                          {acc === null ? '—' : `${acc}%`}
                        </span>
                      </span>
                    </div>
                  )
                })}
              </div>
            </>
          )}

          {selEntry && selEntry.exams.length > 0 && (
            <div className="flex flex-col gap-1 pt-1 border-t border-stone-800">
              {selEntry.exams.map((ex, i) => (
                <div key={i} className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-1.5 text-stone-300 truncate">
                    <Trophy className="w-3.5 h-3.5 text-gold shrink-0" />
                    Экзамен · {TRAINER_LABELS[ex.trainer]}
                  </span>
                  <span className={cn('font-normal shrink-0', ex.pct >= 70 ? 'text-gold' : 'text-amber-400')}>{ex.pct}%</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
