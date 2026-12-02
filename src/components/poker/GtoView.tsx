'use client'

// GTO-чарты: стол, позиция, рейзер (для защиты), раунд; постфлоп — с текстурой
// доски, размерами ставок, смешанными частотами и границами против ставок.
import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { TrainerShell, ScenarioCard } from './TrainerShell'
import { RangeGrid } from './RangeGrid'
import { GAME_NAMES_RU, HOLE_COUNT, sampleRangeHands, omahaRangeComposition, handToSymbols } from '@/lib/poker/handRanges'
import type { GameKind } from '@/lib/poker/handRanges'
import {
  STREET_NAMES_RU, seatsForTable, SEAT_NAMES_RU, basePos, validRaisersForSeat,
  holdemPreflop, holdemAction, omahaPreflop,
  postflopPlan, preflopNotes,
} from '@/lib/poker/gto'
import type { Street, TierPlan } from '@/lib/poker/gto'
import type { Position } from '@/lib/poker/ranges'
import { freqAggregate, freqLabel, mixExamples } from '@/lib/poker/ranges'
import { parseCard, labelNotation } from '@/lib/poker/cards'
import type { Card as PokerCard } from '@/lib/poker/cards'
import { cn } from '@/lib/utils'

const GAMES: GameKind[] = ['holdem', 'omaha4', 'omaha5']
const STREETS: Street[] = ['preflop', 'flop', 'turn', 'river']

/** Параметры для предустановки чартов (например, переход из симулятора раздач). */
export interface GtoInitial {
  game?: GameKind
  players?: number
  seat?: string // базовая позиция (UTG/MP/CO/BTN/SB/BB)
  street?: Street
  situation?: 'open' | 'vsraise'
  opponents?: number
  raiser?: string // базовая позиция рейзера (для ситуации «против рейза»)
}

// предустановки текстуры доски (флоп из 3 карт)
const TEXTURE_PRESETS: Array<{ id: string; label: string; codes: string[] }> = [
  { id: 'dry', label: 'Сухая радуга', codes: ['9h', '4s', '2d'] },
  { id: 'wet', label: 'Связанная', codes: ['9s', '8d', '5h'] },
  { id: 'twotone', label: 'Двухмастная', codes: ['Kd', '9d', '4c'] },
  { id: 'twotoneStr', label: 'Двухмастная связанная', codes: ['Qs', 'Js', 'Td'] },
  { id: 'mono', label: 'Моно-масть', codes: ['8h', '5h', '2h'] },
  { id: 'paired', label: 'Спаренная', codes: ['Ks', 'Kd', '7c'] },
]

const FACING_OPTIONS: Array<{ pct: number; label: string }> = [
  { pct: 0, label: 'Нет ставки' },
  { pct: 33, label: 'Малая 33%' },
  { pct: 66, label: 'Средняя 66%' },
  { pct: 100, label: 'Крупная 100%' },
]

const ACTION_STYLES: Record<'raise' | 'call' | 'fold', string> = {
  raise: 'bg-gold text-stone-950',
  call: 'bg-call/90 text-stone-950',
  fold: 'bg-stone-800/70 text-stone-500',
}

const TIER_DOT: Record<'bet' | 'call' | 'fold', string> = {
  bet: 'bg-gold',
  call: 'bg-call',
  fold: 'bg-red-500',
}

const MIX_CHIP: Record<string, string> = {
  bet: 'bg-gold/15 text-gold/80 border border-gold/40',
  raise: 'bg-gold/15 text-gold/80 border border-gold/40',
  check: 'bg-stone-700/60 text-stone-200 border border-stone-600',
  call: 'bg-call/15 text-stone-300 border border-call/30',
  fold: 'bg-stone-800 text-stone-400 border border-stone-700',
}

const VERDICT_CHIP: Record<string, string> = {
  call: 'bg-call text-stone-950',
  fold: 'bg-red-800/80 text-stone-100',
  raise: 'bg-gold/90 text-white',
  mix: 'bg-amber-600/80 text-white',
}

const VERDICT_LABEL: Record<string, string> = {
  call: 'Колл',
  fold: 'Фолд',
  raise: 'Рейз',
  mix: 'Микс',
}

export function GtoView({ onBack, initial }: { onBack: () => void; initial?: GtoInitial | null }) {
  // предустановка из симулятора: валидируем место за столом под размер стола
  const [game, setGame] = useState<GameKind>(initial?.game ?? 'holdem')
  const [players, setPlayers] = useState(initial?.players ?? 6)
  const [seat, setSeat] = useState(() => {
    const p = initial?.players ?? 6
    const seats = seatsForTable(p)
    if (initial?.seat) {
      const bp = basePos(initial.seat)
      const match = seats.find((s) => basePos(s) === bp)
      if (match) return match
    }
    return seats.includes('CO') ? 'CO' : seats[0]
  })
  const [opponents, setOpponents] = useState(initial?.opponents ?? 0) // 0 только для «открытия» на префлопе
  const [street, setStreet] = useState<Street>(initial?.street ?? 'preflop')
  const [situation, setSituation] = useState<'open' | 'vsraise'>(initial?.situation ?? 'open')
  const [raiser, setRaiser] = useState<Position>(() => (initial?.raiser ? basePos(initial.raiser) : 'CO'))
  const [textureId, setTextureId] = useState('dry')
  const [facing, setFacing] = useState<number>(0)

  const seats = seatsForTable(players)
  const maxOpp = Math.min(players - 1, 8)

  function changePlayers(n: number) {
    setPlayers(n)
    const nextSeats = seatsForTable(n)
    const nextSeat = nextSeats.includes(seat)
      ? seat
      : nextSeats.includes('CO') ? 'CO' : nextSeats[0]
    if (!nextSeats.includes(seat)) setSeat(nextSeat)
    // позиция, открывающая первой за новым столом, не может играть «против рейза»
    if (situation === 'vsraise' && validRaisersForSeat(nextSeat, n).length === 0) setSituation('open')
    setOpponents((o) => Math.min(o, Math.min(n - 1, 8)))
  }

  function changeSeat(s: string) {
    setSeat(s)
    if (situation === 'vsraise' && validRaisersForSeat(s, players).length === 0) setSituation('open')
  }

  function changeStreet(s: Street) {
    setStreet(s)
    if (s !== 'preflop' && opponents < 1) setOpponents(1)
    if (s !== 'preflop') setSituation('open')
  }

  function changeSituation(s: 'open' | 'vsraise') {
    setSituation(s)
    if (s === 'vsraise' && opponents < 1) setOpponents(1)
  }

  const pos = basePos(seat)

  // позиции рейзера для конкретного МЕСТА: существуют за столом данного размера и действуют до героя
  const raiserOptions = useMemo(() => validRaisersForSeat(seat, players), [seat, players])
  const vsRaiseAvailable = raiserOptions.length > 0

  // месту без защиты против рейза (оно открывает первым) показываем открытие
  const activeSituation: 'open' | 'vsraise' = situation === 'vsraise' && !vsRaiseAvailable ? 'open' : situation
  const callers = activeSituation === 'vsraise' && street === 'preflop' ? Math.max(0, opponents - 1) : 0

  const effectiveRaiser = (raiserOptions.includes(raiser) ? raiser : raiserOptions[raiserOptions.length - 1] ?? 'CO')

  const holdemChart = useMemo(() => (street === 'preflop'
    ? holdemPreflop(pos, players, activeSituation, callers, effectiveRaiser)
    : null), [street, pos, players, activeSituation, callers, effectiveRaiser])

  const omahaChart = useMemo(() => (street === 'preflop' && game !== 'holdem'
    ? omahaPreflop(game as 'omaha4' | 'omaha5', pos, players, activeSituation, callers, effectiveRaiser)
    : null), [street, game, pos, players, activeSituation, callers, effectiveRaiser])

  const plan = useMemo(() => (street !== 'preflop'
    ? postflopPlan(game, street, TEXTURE_PRESETS.find((p) => p.id === textureId)?.codes.map((code) => parseCard(code) as PokerCard) ?? [], opponents, seat, facing > 0 ? facing : null)
    : null), [game, street, opponents, seat, textureId, facing])

  const notes = useMemo(() => (street === 'preflop'
    ? preflopNotes(game, pos, activeSituation, callers, effectiveRaiser, players)
    : []), [game, street, pos, activeSituation, callers, effectiveRaiser, players])

  const omahaOpenHands = useMemo(() => {
    if (street !== 'preflop' || game === 'holdem' || !omahaChart) return null
    if (activeSituation === 'open') return sampleRangeHands(game as 'omaha4' | 'omaha5', omahaChart.openPercent, 8, 31)
    return sampleRangeHands(game as 'omaha4' | 'omaha5', omahaChart.threeBetPercent, 5, 17)
  }, [street, game, omahaChart, activeSituation])

  const omahaCallHands = useMemo(() => {
    if (street !== 'preflop' || game === 'holdem' || !omahaChart || activeSituation === 'open') return null
    return sampleRangeHands(game as 'omaha4' | 'omaha5', omahaChart.callPercent, 5, 23)
  }, [street, game, omahaChart, activeSituation])

  const omahaComposition = useMemo(() => {
    if (street !== 'preflop' || game === 'holdem' || !omahaChart) return null
    const percent = activeSituation === 'open' ? omahaChart.openPercent : omahaChart.callPercent
    return omahaRangeComposition(game as 'omaha4' | 'omaha5', percent, 2500)
  }, [street, game, omahaChart, activeSituation])

  return (
    <TrainerShell
      title="GTO-чарты"
      subtitle="Отдельные чарты для столов 2–9-max; защита против рейза — с учётом позиции рейзера"
      onBack={onBack}
    >
      <ScenarioCard>
        {/* Игра */}
        <SelectorRow label="Игра">
          {GAMES.map((g) => (
            <button key={g} type="button" onClick={() => setGame(g)} className={btnCls(game === g)}>
              {GAME_NAMES_RU[g]}
            </button>
          ))}
        </SelectorRow>

        {/* Стол: компактный дропдаун вместо 8 кнопок */}
        <SelectorRow label="Стол">
          <select
            value={players}
            onChange={(e) => changePlayers(Number(e.target.value))}
            className="h-8 rounded-sm bg-stone-800 border border-stone-700 text-stone-200 text-sm font-normal px-2.5 cursor-pointer focus:outline-none focus:ring-1 focus:ring-gold shrink-0"
            aria-label="Размер стола"
          >
            {[2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
              <option key={n} value={n}>{n} игрок{n === 1 ? '' : n < 5 ? 'а' : 'ов'}</option>
            ))}
          </select>
        </SelectorRow>

        {/* Позиция */}
        <SelectorRow label="Позиция">
          {seats.map((s) => (
            <button key={s} type="button" onClick={() => changeSeat(s)} className={btnCls(seat === s)} title={SEAT_NAMES_RU[s] ?? s}>
              {s}
            </button>
          ))}
        </SelectorRow>

        {/* Раунд */}
        <SelectorRow label="Раунд">
          {STREETS.map((s) => (
            <button key={s} type="button" onClick={() => changeStreet(s)} className={btnCls(street === s)}>
              {STREET_NAMES_RU[s]}
            </button>
          ))}
        </SelectorRow>

        {/* Ситуация (только префлоп) */}
        {street === 'preflop' && (
          <SelectorRow label="Ситуация">
            <button type="button" onClick={() => changeSituation('open')} className={btnCls(activeSituation === 'open')}>
              Все сбросили — открытие
            </button>
            <button
              type="button"
              onClick={() => changeSituation('vsraise')}
              disabled={!vsRaiseAvailable}
              title={vsRaiseAvailable ? undefined : 'Это место действует первым — против рейза не играет'}
              className={cn(btnCls(activeSituation === 'vsraise'), !vsRaiseAvailable && 'opacity-40 cursor-not-allowed')}
            >
              Против рейза
            </button>
          </SelectorRow>
        )}

        {/* Позиция рейзера (префлоп, против рейза) */}
        {street === 'preflop' && activeSituation === 'vsraise' && vsRaiseAvailable && (
          <SelectorRow label="Кто рейзил">
            {raiserOptions.map((r) => (
              <button key={r} type="button" onClick={() => setRaiser(r)} className={btnCls(effectiveRaiser === r)} title={SEAT_NAMES_RU[r] ?? r}>
                {r}
              </button>
            ))}
            <span className="text-xs text-stone-500 ml-1">
              чем позже рейзер, тем шире защита
            </span>
          </SelectorRow>
        )}

        {/* Текстура доски (постфлоп) */}
        {street !== 'preflop' && (
          <SelectorRow label="Доска">
            {TEXTURE_PRESETS.map((p) => (
              <button key={p.id} type="button" onClick={() => setTextureId(p.id)} className={btnCls(textureId === p.id)}>
                {p.label}
              </button>
            ))}
          </SelectorRow>
        )}

        {/* Размер ставки оппонента (постфлоп) */}
        {street !== 'preflop' && (
          <SelectorRow label="Ставка оппонента">
            {FACING_OPTIONS.map((o) => (
              <button key={o.pct} type="button" onClick={() => setFacing(o.pct)} className={btnCls(facing === o.pct)}>
                {o.label}
              </button>
            ))}
          </SelectorRow>
        )}

        {/* Соперники */}
        <SelectorRow label={street === 'preflop' && activeSituation === 'open' ? 'Лимпов до вас' : 'Соперников в банке'}>
          {Array.from({ length: (street === 'preflop' && activeSituation === 'open' ? maxOpp + 1 : maxOpp) }, (_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setOpponents(i)}
              className={cn(btnCls(opponents === i), 'w-8')}
              disabled={street !== 'preflop' && i === 0}
            >
              {i}
            </button>
          ))}
          <span className="text-xs text-stone-500 ml-1">
            {street === 'preflop' && activeSituation === 'open'
              ? '(0 — вы действуете первым)'
              : activeSituation === 'vsraise'
                ? `(рейзер + ${Math.max(0, opponents - 1)} колл${Math.max(0, opponents - 1) === 1 ? '' : Math.max(0, opponents - 1) >= 2 && Math.max(0, opponents - 1) <= 4 ? 'а' : 'ов'})`
                : `(до ${maxOpp} — стол ${players}-max)`}
          </span>
        </SelectorRow>
      </ScenarioCard>

      {/* Результат: префлоп */}
      {street === 'preflop' && game === 'holdem' && holdemChart && (
        <PreflopHoldem chart={holdemChart} pos={seat !== pos ? seat : pos} players={players} situation={activeSituation} raiser={effectiveRaiser} opponents={opponents} notes={notes} />
      )}

      {street === 'preflop' && game !== 'holdem' && omahaChart && (
        <PreflopOmaha
          game={game as 'omaha4' | 'omaha5'}
          chart={omahaChart}
          pos={seat !== pos ? seat : pos}
          situation={activeSituation}
          raiser={effectiveRaiser}
          players={players}
          opponents={opponents}
          notes={notes}
          openHands={omahaOpenHands}
          callHands={omahaCallHands}
          composition={omahaComposition}
        />
      )}

      {/* Результат: постфлоп */}
      {street !== 'preflop' && plan && (
        <Card className="border-stone-800 bg-stone-900/60">
          <CardContent className="p-4 sm:p-6 flex flex-col gap-4">
            <h2 className="text-sm font-normal text-stone-100">{plan.intro}</h2>
            <div className="rounded-lg border border-stone-800 bg-neutral-900/50 p-3 flex flex-col gap-1">
              <p className="text-xs font-normal text-amber-200">{plan.textureLabel}</p>
              <p className="text-xs text-stone-300">{plan.textureNote}</p>
            </div>
            {plan.facingLabel && (
              <p className="text-xs text-stone-300">Сценарий: {plan.facingLabel.toLowerCase()} — ниже вердикты и границы по каждому тиру</p>
            )}

            <div className="flex flex-col gap-2">
              {plan.tiers.map((t) => (
                <TierCard key={t.tier} t={t} facingPct={facing > 0 ? facing : null} />
              ))}
            </div>

            <div className="rounded-lg border border-stone-800 bg-neutral-900/50 p-3">
              <p className="text-xs text-stone-200">{plan.multiwayNote}</p>
            </div>
            <p className="text-xs text-stone-400">{plan.positionNote}</p>
            <p className="text-xs text-stone-500">{plan.gameNote}</p>
          </CardContent>
        </Card>
      )}

      <p className="text-xs text-stone-500 leading-relaxed">
        Чарты упрощены для обучения: для каждого размера стола 2–9-max задан свой диапазон открытия; ширина
        защиты против рейза зависит от позиции рейзера. Пограничные руки играются смешанными частотами
        (как в GTO-солвере): доли 3бет/колл/фолд показаны в ячейках сетки, итоговое соотношение действий — в
        сводке сверху. Постфлоп-план учитывает текстуру доски, размер ставки оппонента и смешанные частоты;
        в реальной GTO значения ещё зависят от стеков, тендеров и типов оппонентов. Диапазоны Омахи
        оцениваются по структуре руки (тузы, мастевость, связки, пары).
      </p>
    </TrainerShell>
  )
}

// ---------- Подкомпоненты ----------

function btnCls(active: boolean): string {
  return cn(
    'px-3 h-8 rounded-sm text-xs sm:text-sm font-normal transition shrink-0',
    active ? 'bg-gold text-white' : 'bg-stone-800 text-stone-300 hover:bg-stone-700',
  )
}

function SelectorRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3">
      <span className="text-xs text-stone-400 sm:w-32 shrink-0">{label}:</span>
      <div className="flex flex-nowrap gap-1.5 items-center overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 pb-0.5">{children}</div>
    </div>
  )
}

function SummaryLine({ items }: { items: Array<{ text: string; action?: 'raise' | 'call' | 'fold' }> }) {
  return (
    <div className="flex flex-wrap gap-2 items-center">
      {items.map((it, i) => (
        <span
          key={i}
          className={cn(
            'px-3 py-1.5 rounded-md text-xs font-normal',
            it.action ? ACTION_STYLES[it.action] : 'bg-stone-800 text-stone-200',
          )}
        >
          {it.text}
        </span>
      ))}
    </div>
  )
}

function NotesList({ notes }: { notes: string[] }) {
  return (
    <ul className="text-xs text-stone-300 flex flex-col gap-1 list-disc pl-4">
      {notes.map((n, i) => <li key={i}>{n}</li>)}
    </ul>
  )
}

function TierCard({ t, facingPct }: { t: TierPlan; facingPct: number | null }) {
  return (
    <div className="rounded-lg border border-stone-800 bg-stone-900/80 p-3 flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <span className={cn('w-2.5 h-2.5 rounded-full shrink-0', TIER_DOT[t.action])} />
        <span className="text-sm font-normal text-stone-100">{t.tier}</span>
        <span className="text-xs text-stone-500">{t.examples}</span>
      </div>
      <p className="text-xs text-stone-300 pl-4"><span className="text-gold">На инициативе:</span> {t.line}</p>
      <div className="flex flex-wrap gap-1.5 pl-4">
        {t.mix.map((m, i) => (
          <span key={i} className={cn('px-2 py-0.5 rounded text-[11px] font-normal', MIX_CHIP[m.action] ?? MIX_CHIP.fold)}>
            {m.label}
          </span>
        ))}
      </div>
      <p className="text-xs text-stone-400 pl-4">{t.sizeNote}</p>
      {facingPct != null && t.verdict && (
        <div className="pl-4 flex items-center gap-2 flex-wrap">
          <span className={cn('px-2 py-0.5 rounded text-[11px] font-normal', VERDICT_CHIP[t.verdict.verdict])}>
            {VERDICT_LABEL[t.verdict.verdict]}
          </span>
          <span className="text-xs text-stone-300">{t.verdict.note}</span>
        </div>
      )}
      <p className="text-xs text-stone-400 pl-4"><span className="text-stone-300">Границы:</span> {t.vsBetNote}</p>
      {t.textureNote && <p className="text-xs text-amber-300/70 pl-4">Текстура: {t.textureNote}</p>}
    </div>
  )
}

function PreflopHoldem({
  chart, pos, players, situation, raiser, opponents, notes,
}: {
  chart: ReturnType<typeof holdemPreflop>
  pos: string
  players: number
  situation: 'open' | 'vsraise'
  raiser: string
  opponents: number
  notes: string[]
}) {
  const agg = situation === 'vsraise' && chart.freq.size > 0
    ? freqAggregate(chart.freq)
    : null
  const mixes = situation === 'vsraise' && chart.freq.size > 0 ? mixExamples(chart.freq, 3) : []
  return (
    <Card className="border-stone-800 bg-stone-900/60">
      <CardContent className="p-4 sm:p-6 flex flex-col gap-4">
        <SummaryLine
          items={agg
            ? [
                { text: `3бет: ${agg.raise.toFixed(0)}%`, action: 'raise' },
                { text: `Колл: ${agg.call.toFixed(0)}%`, action: 'call' },
                { text: `Фолд: ${agg.fold.toFixed(0)}%`, action: 'fold' },
              ]
            : [
                { text: `Рейз: топ ${chart.raisePct.toFixed(0)}% рук`, action: 'raise' },
                { text: 'Фолд: остальное', action: 'fold' },
              ]}
        />
        {agg && (
          <p className="text-xs text-stone-500">
            Соотношение действий по всем комбинациям (частоты GTO). Без миксов: 3бет — топ {chart.raisePct.toFixed(0)}%, колл — топ {chart.callPct.toFixed(0)}%.
          </p>
        )}
        {mixes.length > 0 && (
          <div className="rounded-lg border border-stone-800 bg-neutral-900/50 p-3 flex flex-col gap-1.5">
            <p className="text-xs text-amber-200">Смешанные частоты (пограничные руки играются обоими действиями)</p>
            <div className="flex flex-wrap gap-1.5">
              {mixes.map((e) => (
                <span key={e.cls} className="px-2 py-0.5 rounded text-[11px] font-normal bg-stone-800 text-stone-200">
                  {labelNotation(e.cls)}: {freqLabel(e.f)}
                </span>
              ))}
            </div>
          </div>
        )}
        <LegendHoldem situation={situation} />
        <RangeGrid getAction={(cls) => holdemAction(cls, chart)} getFreq={(cls) => chart.freq.get(cls)} />
        <p className="text-xs text-stone-400">
          {situation === 'open'
            ? `Открытие с ${pos} за столом ${players}-max — отдельный чарт под этот размер стола.`
            : `Защита ${pos} против открытия с ${raiser} за столом ${players}-max${opponents > 1 ? ` и ${opponents - 1} колл${opponents - 1 === 1 ? 'ом' : 'ами'}` : ''}. В ячейке микса цифры — доли действий: 3бет·колл·фолд.`}
        </p>
        <NotesList notes={notes} />
      </CardContent>
    </Card>
  )
}

function LegendHoldem({ situation }: { situation: 'open' | 'vsraise' }) {
  // пилюли-чипы над сеткой — в едином стиле с «Диапазонами префлоп»
  return (
    <div className="flex flex-wrap gap-2 text-xs">
      <span className="flex items-center gap-1.5 rounded-full bg-gold/90 text-stone-950 px-2.5 py-1 font-normal">
        <span className="w-2 h-2 rounded-full bg-stone-950/70 inline-block" /> {situation === 'open' ? 'Рейз (открытие)' : '3бет'}
      </span>
      {situation === 'vsraise' && (
        <span className="flex items-center gap-1.5 rounded-full bg-call/90 text-stone-950 px-2.5 py-1 font-normal">
          <span className="w-2 h-2 rounded-full bg-stone-950/50 inline-block" /> Колл
        </span>
      )}
      <span className="flex items-center gap-1.5 rounded-full bg-stone-800/80 border border-stone-700 text-stone-300 px-2.5 py-1 font-normal">
        <span className="w-2 h-2 rounded-full bg-stone-600 inline-block" /> Фолд
      </span>
    </div>
  )
}

function PreflopOmaha({
  game, chart, pos, situation, raiser, players, opponents, notes, openHands, callHands, composition,
}: {
  game: 'omaha4' | 'omaha5'
  chart: ReturnType<typeof omahaPreflop>
  pos: string
  situation: 'open' | 'vsraise'
  raiser: string
  players: number
  opponents: number
  notes: string[]
  openHands: PokerCard[][] | null
  callHands: PokerCard[][] | null
  composition: Array<{ label: string; pct: number }> | null
}) {
  const hc = HOLE_COUNT[game]
  return (
    <Card className="border-stone-800 bg-stone-900/60">
      <CardContent className="p-4 sm:p-6 flex flex-col gap-4">
        <SummaryLine
          items={situation === 'open'
            ? [
                { text: `Рейз: топ ${chart.openPercent.toFixed(0)}% рук (оценка ≥ ${chart.openThreshold.toFixed(0)})`, action: 'raise' },
                { text: 'Фолд: слабее', action: 'fold' },
              ]
            : [
                { text: `3бет ≈ ${chart.threeBetPercent.toFixed(0)}% (оценка ≥ ${chart.threeBetThreshold.toFixed(0)})`, action: 'raise' },
                { text: `Колл ≈ ${(chart.callPercent - chart.threeBetPercent).toFixed(0)}%`, action: 'call' },
                { text: `Фолд ≈ ${(100 - chart.callPercent).toFixed(0)}%`, action: 'fold' },
              ]}
        />
        {situation === 'vsraise' && (
          <p className="text-xs text-stone-500">
            У границ 3бет/колл и колл/фолд частоты плавно смешаны (зона ±3% диапазона): пограничные руки играются обоими действиями.
          </p>
        )}

        {openHands && openHands.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <span className="text-xs text-stone-400">
              {situation === 'open' ? 'Примеры рук на рейз:' : 'Примеры рук на 3бет:'}
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {openHands.map((h, i) => (
                <span key={i} className="px-2 py-1.5 rounded-md bg-stone-900 border border-stone-700 text-xs text-stone-100 text-center">
                  {handToSymbols(h)}
                </span>
              ))}
            </div>
          </div>
        )}

        {callHands && callHands.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <span className="text-xs text-stone-400">Примеры рук на колл:</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {callHands.map((h, i) => (
                <span key={i} className="px-2 py-1.5 rounded-md bg-stone-900 border border-stone-600 text-xs text-stone-100 text-center">
                  {handToSymbols(h)}
                </span>
              ))}
            </div>
          </div>
        )}

        {composition && (
          <div className="flex flex-col gap-1.5">
            <span className="text-xs text-stone-400">
              Состав диапазона ({situation === 'open' ? 'рейз' : 'колл'}, {hc} карт):
            </span>
            {composition.filter((c) => c.pct > 0).map((c) => (
              <div key={c.label} className="flex items-center gap-2 text-xs">
                <span className="w-40 text-stone-400 shrink-0">{c.label}</span>
                <div className="flex-1 h-2 bg-stone-800 rounded-full overflow-hidden">
                  <div className="bg-gold/80 h-full" style={{ width: `${Math.min(100, c.pct)}%` }} />
                </div>
                <span className="w-10 text-right text-stone-300">{c.pct}%</span>
              </div>
            ))}
          </div>
        )}

        <p className="text-xs text-stone-400">
          {situation === 'open'
            ? `Открытие с ${pos} (${game === 'omaha4' ? 'PLO4' : 'PLO5'}) за столом ${players}-max — отдельный чарт под этот размер стола.`
            : `Защита ${pos} против открытия с ${raiser} (${game === 'omaha4' ? 'PLO4' : 'PLO5'}, стол ${players}-max)${opponents > 1 ? ` и ${opponents - 1} колл${opponents - 1 === 1 ? 'ом' : 'ами'}` : ''}.`}
        </p>
        <NotesList notes={notes} />
      </CardContent>
    </Card>
  )
}
