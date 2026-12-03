'use client'

// Главная по прототипу «чёрное золото»: эмблема-клуб + Suited / POKER TRAINING,
// две стат-карты (серия, точность), XP-бар уровня, сетка категорий 2×3,
// широкая золотая строка доната и футер с игрой ответственно.
import { useMemo, useState } from 'react'
import { Flame, Zap, Sigma, Target, Percent, Swords, Layers, Grid3x3, Calculator, Trophy, Club, Copy, SquareStack, Shuffle, Dices, Compass, BookOpen, RotateCcw, CalendarDays, Medal, Users, Heart, ArrowLeft, ChevronRight } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog'
import { TrainerId, useStats, accuracy, levelFor, effectiveStreak, dayEntryTotals, DayEntry } from '@/store/stats'
import { cn } from '@/lib/utils'

export type ViewId = TrainerId | 'ranges' | 'calculator' | 'gto' | 'theory' | 'calendar' | 'achievements' | 'live' | 'donate' | 'home'

interface ModeCard {
  id: ViewId
  title: string
  desc: string
  icon: typeof Zap
  trainer?: TrainerId
}

interface Category {
  key: string
  title: string
  blurb: string
  icon: typeof Zap
  items?: ModeCard[] // без items — переход сразу к экрану (direct)
  direct?: ViewId
}

export const CATEGORIES: Category[] = [
  {
    key: 'sims',
    title: 'Симуляторы',
    blurb: 'Полные раздачи с решениями: Холдем и Омахи — на одной и двух досках',
    icon: Shuffle,
    items: [
      { id: 'sim', title: 'Симулятор Holdem', desc: 'Решения на префлопе и постфлопе с разбором', icon: Zap, trainer: 'sim' },
      { id: 'omahaSim', title: 'Симулятор Омаха', desc: 'Классическая 4-card Омаха: решения по GTO-чартам и эквити', icon: Dices, trainer: 'omahaSim' },
      { id: 'omaha4sim', title: 'Симулятор 4-card Омаха (2 доски)', desc: 'Две доски открываются синхронно: флопы, терны и риверы — решение на каждой улице', icon: Copy, trainer: 'omaha4sim' },
      { id: 'omaha5sim', title: 'Симулятор 5-card Омаха (2 доски)', desc: 'Пять карт руки на двух досках: раздача от флопа до ривера с разбором эквити', icon: SquareStack, trainer: 'omaha5sim' },
      { id: 'live', title: 'Живая игра', desc: 'Визуальный стол 2–9 игроков: полные раздачи от префлопа до ривера — Холдем и Омахи', icon: Users },
    ],
  },
  {
    key: 'trainers',
    title: 'Тренажеры',
    blurb: 'Математика, аутсы, EV и чтение комбинаций — короткие упражнения',
    icon: Target,
    items: [
      { id: 'math', title: 'Математика', desc: 'Пот-оддсы, правило 2 и 4, MDF, SPR, комбинации и блефы', icon: Sigma, trainer: 'math' },
      { id: 'outs', title: 'Аутсы и эквити', desc: '13 сценариев: от флеш-дро до отравленных аутсов', icon: Target, trainer: 'outs' },
      { id: 'ev', title: 'EV-тренажёр', desc: 'Найдите верный EV колла из пяти вариантов', icon: Percent, trainer: 'ev' },
      { id: 'winner', title: 'Кто победил? Holdem', desc: 'Определяйте выигрышную руку в Холдеме', icon: Swords, trainer: 'winner' },
      { id: 'omaha', title: 'Кто победил? Омаха', desc: '4 карты руки: ровно 2 + 3 с доски — кто победил?', icon: Club, trainer: 'omaha' },
      { id: 'omaha4', title: 'Кто победил? 4-card Омаха (2 доски)', desc: 'Двойной борд: какие доски вы выигрываете?', icon: Copy, trainer: 'omaha4' },
      { id: 'omaha5', title: 'Кто победил? 5-card Омаха (2 доски)', desc: 'Пять карт руки на двух досках — чтение двух банков', icon: SquareStack, trainer: 'omaha5' },
      { id: 'combo', title: 'Какая комбинация?', desc: 'Узнавайте силу собранной руки', icon: Layers, trainer: 'combo' },
    ],
  },
  {
    key: 'calculator',
    title: 'Калькулятор эквити',
    blurb: 'Холдем и Омаха 3/4/5 карт: до 8 оппонентов, одна доска или две',
    icon: Calculator,
    direct: 'calculator',
  },
  {
    key: 'theory',
    title: 'Теория покера',
    blurb: 'Правила, комбинации, оддсы, EV, блокеры, PLO и словарь терминов',
    icon: BookOpen,
    direct: 'theory',
  },
  {
    key: 'ranges',
    title: 'Диапазоны',
    blurb: 'Чарты: что играть по позициям, а что сбрасывать',
    icon: Grid3x3,
    items: [
      { id: 'gto', title: 'GTO-чарты', desc: 'Стол, позиция, соперники и раунд: что играть, что сбрасывать', icon: Compass },
      { id: 'ranges', title: 'Диапазоны префлоп', desc: 'Чарты 2–9-max по позициям и рейзеру', icon: Grid3x3 },
    ],
  },
  {
    key: 'progress',
    title: 'Прогресс',
    blurb: 'Календарь занятий, уровни XP и бейджи',
    icon: Medal,
    items: [
      { id: 'calendar', title: 'Календарь', desc: 'Статистика прохождения упражнений по дням: активность, точность, серии', icon: CalendarDays },
      { id: 'achievements', title: 'Достижения', desc: 'Уровни XP и бейджи: серии дней, дневные цели, экзамены', icon: Medal },
    ],
  },
  {
    key: 'donate',
    title: 'Поддержать Suited',
    blurb: 'Донат на Boosty — проект остаётся бесплатным',
    icon: Heart,
    direct: 'donate',
  },
]

/** русские множественные формы: plural(5, 'день', 'дня', 'дней') → «дней» */
function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10
  const m100 = n % 100
  if (m10 === 1 && m100 !== 11) return one
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few
  return many
}

/** Ключ дневного журнала 'YYYY-MM-DD' (совпадает с ключами dayLog в store) */
function dayKeyOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Сумма ответов за диапазон дат включительно (локальные даты, включая границы) */
function sumDayRange(dayLog: Record<string, DayEntry>, from: Date, to: Date): { attempts: number; correct: number } {
  let attempts = 0
  let correct = 0
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate())
  while (d <= end) {
    const t = dayEntryTotals(dayLog[dayKeyOf(d)])
    attempts += t.attempts
    correct += t.correct
    d.setDate(d.getDate() + 1)
  }
  return { attempts, correct }
}

/** Периоды карточки «Точность» на главной — переключаются нажатием по карточке */
const ACC_PERIODS = [
  'Точность сегодня',
  'Точность на этой неделе',
  'Точность в этом месяце',
  'Точность за все время',
] as const

/** Золотой чип-иконка (эмблема категории/статуса) */
function IconChip({ icon: Icon, size = 'md' }: { icon: typeof Zap; size?: 'md' | 'lg' }) {
  return (
    <div
      className={cn(
        'rounded-xl bg-gold/12 border border-gold/30 flex items-center justify-center shrink-0',
        size === 'md' ? 'w-10 h-10' : 'w-11 h-11',
      )}
    >
      <Icon className={size === 'md' ? 'w-5 h-5' : 'w-5.5 h-5.5'} />
    </div>
  )
}

/** Карточка одного режима (используется на внутренних страницах категорий). */
function ModeCardButton({ m, onSelect }: { m: ModeCard; onSelect: (v: ViewId) => void }) {
  const stats = useStats((s) => s.stats)
  const Icon = m.icon
  const acc = m.trainer ? accuracy(stats[m.trainer].correct, stats[m.trainer].attempts) : null
  return (
    <button type="button" onClick={() => onSelect(m.id)} className="text-left">
      <Card className="border-border bg-card/80 hover:border-gold/40 hover:bg-card-soft/70 transition-all h-full">
        <CardContent className="p-4 flex items-start gap-3">
          <div className="mt-0.5"><IconChip icon={Icon} /></div>
          <div className="min-w-0">
            <h3 className="font-normal text-stone-100 text-base sm:text-lg">{m.title}</h3>
            <p className="text-xs text-stone-400 mt-0.5">{m.desc}</p>
            {acc !== null && (
              <p className={cn('text-xs mt-1.5 font-normal', acc >= 70 ? 'text-gold' : 'text-stone-400')}>
                Точность: {acc}%
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    </button>
  )
}

export function HomeView({ onSelect, openCat, onOpenCat }: {
  onSelect: (v: ViewId) => void
  openCat: string | null
  onOpenCat: (key: string | null) => void
}) {
  const stats = useStats((s) => s.stats)
  const streak = useStats((s) => s.streak)
  const bestStreak = useStats((s) => s.bestStreak)
  const lastPlayedDate = useStats((s) => s.lastPlayedDate)
  const xp = useStats((s) => s.xp ?? 0)
  const resetAll = useStats((s) => s.resetAll)
  const lvl = levelFor(xp)
  // серия с учётом «протухания»: после пропуска 2+ дней показываем 0, а не устаревшее значение
  const shownStreak = effectiveStreak(streak, lastPlayedDate)

  const totalAttempts = Object.values(stats).reduce((a, t) => a + t.attempts, 0)
  const totalCorrect = Object.values(stats).reduce((a, t) => a + t.correct, 0)
  const overall = accuracy(totalCorrect, totalAttempts)

  // точность за выбранный период: сегодня/неделя/месяц — по дневному журналу (тот же
  // источник, что и в календаре), «за все время» — по общим итогам (как раньше)
  const dayLog = useStats((s) => s.dayLog ?? {})
  const [accPeriod, setAccPeriod] = useState(0)
  const periodAcc = useMemo(() => {
    if (accPeriod === 3) return { acc: overall, attempts: totalAttempts }
    const nowD = new Date()
    let range: { attempts: number; correct: number }
    if (accPeriod === 0) {
      range = dayEntryTotals(dayLog[dayKeyOf(nowD)])
    } else if (accPeriod === 1) {
      const mon = new Date(nowD)
      mon.setDate(nowD.getDate() - ((nowD.getDay() + 6) % 7)) // понедельник текущей недели
      range = sumDayRange(dayLog, mon, nowD)
    } else {
      range = sumDayRange(dayLog, new Date(nowD.getFullYear(), nowD.getMonth(), 1), nowD)
    }
    return { acc: accuracy(range.correct, range.attempts), attempts: range.attempts }
  }, [accPeriod, dayLog, overall, totalAttempts])

  const cat = openCat ? CATEGORIES.find((c) => c.key === openCat) ?? null : null

  // ===== Внутренняя страница категории =====
  if (cat && cat.items) {
    const CatIcon = cat.icon
    return (
      <div className="w-full max-w-3xl mx-auto px-4 pb-10 pt-4 flex flex-col gap-5">
        <div className="flex items-center justify-between gap-3">
          <Button2 onClick={() => onOpenCat(null)}>
            <ArrowLeft className="w-4 h-4" /> Категории
          </Button2>
        </div>

        <div className="flex items-start gap-3">
          <IconChip icon={CatIcon} size="lg" />
          <div>
            <h1 className="text-2xl sm:text-3xl font-light text-stone-50">{cat.title}</h1>
            <p className="text-sm text-stone-400">{cat.blurb}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {cat.items.map((m) => (
            <ModeCardButton key={m.id} m={m} onSelect={onSelect} />
          ))}
        </div>
      </div>
    )
  }

  // ===== Главная (прототип «чёрное золото») =====
  return (
    <div className="w-full max-w-3xl mx-auto px-4 pb-10 pt-8 flex flex-col gap-4">
      {/* Шапка: эмблема + название + подпись */}
      <section className="flex flex-col items-center gap-5">
        <div className="flex items-center gap-5">
          {/* эмблема приложения: тёмный скруглённый квадрат с золотой каймой и клубом */}
          <div
            className="w-[76px] h-[76px] rounded-[22px] border-2 border-gold/70 bg-gradient-to-b from-[#262a30] to-[#0e0f12] flex items-center justify-center shrink-0 shadow-[0_0_30px_rgba(212,175,55,0.22)]"
            aria-hidden="true"
          >
            <Club className="w-10 h-10 text-gold" fill="currentColor" strokeWidth={0.8} />
          </div>
          <div className="flex flex-col">
            <h1 className="text-5xl sm:text-6xl text-stone-50 leading-none">Suited</h1>
            <span className="text-gold text-[11px] sm:text-xs tracking-[0.42em] mt-2 pl-0.5 whitespace-nowrap">
              POKER TRAINING
            </span>
          </div>
        </div>
        <div className="text-center">
          <p className="text-lg sm:text-xl text-stone-100">Играй лучше. Думай глубже.</p>
          <p className="text-sm text-stone-400 mt-1">
            Тренировка покерных навыков: Texas Hold&apos;em и Омаха.
          </p>
        </div>
      </section>

      {/* Статистика: серия и точность */}
      <section className="grid grid-cols-2 gap-3" aria-label="Статистика">
        <Card className="border-border bg-card/80">
          <CardContent className="p-4 flex items-start gap-3">
            <IconChip icon={Flame} />
            <div className="min-w-0">
              <p className="text-xs text-stone-400">Серия занятий</p>
              <p className="text-2xl text-stone-50 mt-0.5 whitespace-nowrap">
                {shownStreak} {plural(shownStreak, 'день', 'дня', 'дней')}
              </p>
              <p className="text-[11px] text-stone-500 mt-0.5 whitespace-nowrap">
                Рекорд: {bestStreak} {plural(bestStreak, 'день', 'дня', 'дней')}
              </p>
            </div>
          </CardContent>
        </Card>
        <button
          type="button"
          onClick={() => setAccPeriod((p) => (p + 1) % ACC_PERIODS.length)}
          className="text-left"
          aria-label="Переключить период точности"
        >
          <Card className="border-border bg-card/80 hover:border-gold/40 hover:bg-card-soft/70 transition-all h-full">
            <CardContent className="p-4 flex items-start gap-3">
              <IconChip icon={Target} />
              <div className="min-w-0">
                <p className="text-xs text-stone-400">{ACC_PERIODS[accPeriod]}</p>
                <p className="text-2xl text-stone-50 mt-0.5">{periodAcc.acc === null ? '—' : `${periodAcc.acc}%`}</p>
                <p className="text-[11px] text-stone-500 mt-0.5 whitespace-nowrap">
                  {periodAcc.attempts} {plural(periodAcc.attempts, 'ответ', 'ответа', 'ответов')}
                </p>
                <div className="flex gap-1 mt-1.5" aria-hidden="true">
                  {ACC_PERIODS.map((_, i) => (
                    <span key={i} className={cn('w-1.5 h-1.5 rounded-full', i === accPeriod ? 'bg-gold' : 'bg-stone-700')} />
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </button>
      </section>

      {/* Уровень: XP-бар, клик открывает достижения */}
      <section aria-label="Уровень">
        <button type="button" onClick={() => onSelect('achievements')} className="w-full text-left">
          <Card className="border-gold/30 bg-card/80 hover:border-gold/60 transition">
            <CardContent className="p-4 flex items-center gap-3">
              <IconChip icon={Trophy} />
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="text-stone-200 whitespace-nowrap">
                    Уровень {lvl.index + 1} · <span className="text-gold">{xp.toLocaleString('ru-RU')} XP</span>
                  </span>
                  {lvl.next ? (
                    <span className="text-stone-500 whitespace-nowrap">
                      {(lvl.next.xp - xp).toLocaleString('ru-RU')} XP до «{lvl.next.name}»
                    </span>
                  ) : (
                    <span className="text-gold">максимальный уровень</span>
                  )}
                </div>
                <div className="h-1.5 rounded-full bg-stone-800 overflow-hidden mt-2">
                  <div className="h-full rounded-full bg-gold" style={{ width: `${Math.round(lvl.progress * 100)}%` }} />
                </div>
              </div>
            </CardContent>
          </Card>
        </button>
      </section>

      {/* Категории: клик по разделу открывает его наполнение (донат — отдельной строкой ниже) */}
      <section aria-label="Разделы" className="grid grid-cols-2 gap-3 pt-1">
        {CATEGORIES.filter((c) => c.key !== 'donate').map((c) => {
          const Icon = c.icon
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => {
                if (c.direct) {
                  onOpenCat(null)
                  onSelect(c.direct)
                } else {
                  onOpenCat(c.key)
                }
              }}
              className="text-left"
            >
              <Card className="h-full border-border bg-card/80 hover:border-gold/40 hover:bg-card-soft/70 transition-all">
                <CardContent className="p-4 flex flex-col gap-2.5 h-full">
                  <IconChip icon={Icon} size="lg" />
                  <div className="flex items-center justify-between gap-1.5">
                    <h2 className="font-normal text-stone-50 text-base leading-tight">{c.title}</h2>
                    <ChevronRight className="w-4 h-4 text-stone-500 shrink-0" />
                  </div>
                  <p className="text-xs text-stone-400 leading-relaxed flex-1">{c.blurb}</p>
                  {c.items && (
                    <p className="text-[11px] text-stone-500">
                      {c.items.length} режим{c.items.length === 1 ? '' : c.items.length < 5 ? 'а' : 'ов'}
                    </p>
                  )}
                </CardContent>
              </Card>
            </button>
          )
        })}
      </section>

      {/* Донат: обычная строка без золотого выделения */}
      <section aria-label="Поддержка проекта">
        <button
          type="button"
          onClick={() => {
            onOpenCat(null)
            onSelect('donate')
          }}
          className="w-full"
        >
          <Card className="border-border bg-card/80 hover:border-gold/40 hover:bg-card-soft/70 transition-all">
            <CardContent className="py-3.5 px-4 flex items-center justify-center gap-2.5">
              <Heart className="w-5 h-5 text-gold" />
              <span className="text-stone-50 text-sm font-normal">Поддержать Suited</span>
              <ChevronRight className="w-4 h-4 text-stone-400" />
            </CardContent>
          </Card>
        </button>
      </section>

      {/* Футер: ответственная игра + сброс статистики */}
      <footer className="flex flex-col items-center gap-2 pt-2 pb-2">
        <p className="text-center text-[11px] text-stone-500 leading-relaxed max-w-md">
          Играйте ответственно. Это образовательное приложение: без ставок и реальных денег.
          Покер-навыки тренируются практикой — по 10–15 минут в день.
        </p>
        {totalAttempts > 0 && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <button
                type="button"
                className="flex items-center gap-1.5 text-[11px] text-stone-600 hover:text-red-400 transition"
                aria-label="Сбросить статистику"
              >
                <RotateCcw className="w-3 h-3" />
                Сбросить статистику
              </button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Сбросить всю статистику?</AlertDialogTitle>
                <AlertDialogDescription>
                  Будут удалены ответы по всем режимам, статистика по типам задач, дневная статистика, серия дней, XP и бейджи. Действие необратимо.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Отмена</AlertDialogCancel>
                <AlertDialogAction
                  onClick={resetAll}
                  className="bg-red-600 text-white hover:bg-red-500"
                >
                  Сбросить
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </footer>
    </div>
  )
}

/** Локальная кнопка-назад (в стиле ghost). */
function Button2({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-2 rounded-md px-3 h-9 text-sm text-stone-300 hover:text-white hover:bg-stone-800/60 transition"
    >
      {children}
    </button>
  )
}
