'use client'

// Просмотр диапазонов префлоп: отдельные чарты под каждый размер стола 2–9-max,
// защита против рейза — с учётом позиции рейзера и размера стола.
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { TrainerShell, ScenarioCard } from './TrainerShell'
import { RangeGrid, RangeLegend, classFor, RangeCellAction } from './RangeGrid'
import {
  Position, openRangeClassesFor, vsRaiseCharts, rangePercent,
  POSITION_NAMES_RU, validRaisersFor, tablePositions,
} from '@/lib/poker/ranges'
import { cn } from '@/lib/utils'

type Mode = 'open' | 'vsRaise'

const SIZES = [2, 3, 4, 5, 6, 7, 8, 9]

export function RangesView({ onBack }: { onBack: () => void }) {
  const [players, setPlayers] = useState(6)
  const [pos, setPos] = useState<Position>('UTG')
  const [mode, setMode] = useState<Mode>('open')
  const [raiser, setRaiser] = useState<Position>('CO')

  const positions = useMemo(() => tablePositions(players), [players])
  const effectivePos = positions.includes(pos) ? pos : positions.includes('CO') ? 'CO' : positions[0]

  // рейзеры, существующие за столом данного размера и действующие до защитника;
  // при смене защитника/размера подставляем ближайшего валидного
  const raiserOptions = useMemo(() => validRaisersFor(effectivePos, players), [effectivePos, players])
  const effectiveRaiser = raiserOptions.includes(raiser)
    ? raiser
    : raiserOptions[raiserOptions.length - 1]
  const vsRaiseAvailable = raiserOptions.length > 0

  const chart = useMemo(() => (mode === 'open' || !effectiveRaiser
    ? null
    : vsRaiseCharts(effectivePos, effectiveRaiser, players)), [mode, effectivePos, effectiveRaiser, players])

  const openSet = useMemo(() => openRangeClassesFor(effectivePos, players), [effectivePos, players])

  function getAction(cls: string): RangeCellAction {
    if (mode === 'open') return openSet.has(cls) ? 'raise' : 'fold'
    if (!chart) return 'fold'
    if (chart.threeBet.has(cls)) return 'raise'
    if (chart.call.has(cls)) return 'call'
    return 'fold'
  }

  function changePlayers(n: number) {
    setPlayers(n)
    const next = tablePositions(n)
    const nextPos = next.includes(pos) ? pos : next.includes('CO') ? 'CO' : next[0]
    if (!next.includes(pos)) setPos(nextPos)
    // рейзер должен существовать за новым столом и действовать до защитника
    const opts = validRaisersFor(nextPos, n)
    if (!opts.includes(raiser)) setRaiser(opts[opts.length - 1] ?? 'CO')
    if (mode === 'vsRaise' && opts.length === 0) setMode('open') // позиция открывает первой
  }

  function changePos(p: Position) {
    setPos(p)
    const opts = validRaisersFor(p, players)
    if (!opts.includes(raiser)) setRaiser(opts[opts.length - 1] ?? 'CO')
    if (mode === 'vsRaise' && opts.length === 0) setMode('open')
  }

  let pctLabel = ''
  if (mode === 'open') {
    pctLabel = effectivePos === 'BB'
      ? `рейз ≈ ${rangePercent(openSet).toFixed(0)}% рук, остальное — чек · стол ${players}-max`
      : `≈ ${rangePercent(openSet).toFixed(0)}% всех рук · стол ${players}-max`
  } else if (chart) {
    pctLabel = `3бет ≈ ${chart.threeBetPct.toFixed(0)}% · колл ≈ ${chart.callPct.toFixed(0)}% против открытия с ${effectiveRaiser} (стол ${players}-max)`
  }

  return (
    <TrainerShell
      title="Диапазоны префлоп"
      subtitle={`Упрощённые GTO-чарты для столов 2–9-max, стек 100bb: отдельный чарт под каждый размер`}
      trainerId="ranges"
      onBack={onBack}
    >
      <div className="flex items-center gap-2">
        <span className="text-xs text-stone-400">Стол:</span>
        <select
          value={players}
          onChange={(e) => changePlayers(Number(e.target.value))}
          className="h-8 rounded-md bg-stone-800 border border-stone-700 text-stone-200 text-sm font-normal px-2.5 cursor-pointer focus:outline-none focus:ring-1 focus:ring-emerald-500"
          aria-label="Размер стола"
        >
          {SIZES.map((n) => (
            <option key={n} value={n}>{n}-max</option>
          ))}
        </select>
      </div>
      <div className="flex flex-nowrap gap-1.5 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 pb-0.5">
        {positions.map((p) => (
          <Button
            key={p}
            size="sm"
            variant={effectivePos === p ? 'default' : 'outline'}
            onClick={() => changePos(p)}
            className={cn('shrink-0', effectivePos === p ? 'bg-emerald-600 text-white hover:bg-emerald-500' : 'border-stone-600 bg-stone-800/60 text-stone-200 hover:bg-stone-700')}
          >
            {p}
          </Button>
        ))}
      </div>
      <div className="flex gap-1.5">
        <Button
          size="sm"
          variant={mode === 'open' ? 'default' : 'outline'}
          onClick={() => setMode('open')}
          className={cn('shrink-0', mode === 'open' ? 'bg-emerald-600 text-white hover:bg-emerald-500' : 'border-stone-600 bg-stone-800/60 text-stone-200')}
        >
          Открытие
        </Button>
        <Button
          size="sm"
          variant={mode === 'vsRaise' ? 'default' : 'outline'}
          onClick={() => setMode('vsRaise')}
          disabled={!vsRaiseAvailable}
          title={vsRaiseAvailable ? undefined : 'Эта позиция действует первой — против рейза не играет'}
          className={cn('shrink-0', mode === 'vsRaise'
            ? 'bg-emerald-600 text-white hover:bg-emerald-500'
            : 'border-stone-600 bg-stone-800/60 text-stone-200 disabled:opacity-40 disabled:cursor-not-allowed')}
        >
          Против рейза
        </Button>
      </div>

      {mode === 'vsRaise' && raiserOptions.length > 0 && (
        <div className="flex flex-nowrap gap-1.5 items-center overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 pb-0.5">
          <span className="text-xs text-stone-400 shrink-0 mr-1">Кто рейзил:</span>
          {raiserOptions.map((r) => (
            <Button
              key={r}
              size="sm"
              variant={effectiveRaiser === r ? 'default' : 'outline'}
              onClick={() => setRaiser(r)}
              className={cn('shrink-0', effectiveRaiser === r ? 'bg-emerald-600 text-white hover:bg-emerald-500' : 'border-stone-600 bg-stone-800/60 text-stone-200 hover:bg-stone-700')}
            >
              {r}
            </Button>
          ))}
        </div>
      )}

      <ScenarioCard>
        <div className="flex flex-col gap-3">
          <div>
            <h2 className="text-base font-normal text-stone-100">
              {mode === 'open'
                ? effectivePos === 'BB'
                  ? `BB после лимпов: чек или рейз (${players}-max)`
                  : `Открытие рейза с ${POSITION_NAMES_RU[effectivePos]} (${players}-max)`
                : `Защита ${POSITION_NAMES_RU[effectivePos]} против открытия с ${effectiveRaiser}`}
            </h2>
            <p className="text-xs text-stone-400">{pctLabel}</p>
          </div>
          <RangeLegend />
          <RangeGrid getAction={getAction} />
          <p className="text-xs text-stone-500">
            Чарты упрощены для обучения: для каждого размера стола задана своя ширина открытия; диапазон защиты
            зависит от позиции рейзера — против поздних открытий (CO/BTN/SB) коллы в 1,4–2,4 раза шире, чем против UTG.
            В списке «Кто рейзил» только позиции, реально существующие за выбранным столом и действующие до вас,
            поэтому позиция, открывающая первой (UTG на столах 6–9-max, MP на 5-max, CO на 4-max), чарта «против рейза»
            не имеет. За столами 7–9-max место сразу после UTG — это MP: для «второй ранней против открытия с UTG»
            выберите MP, а подробный сценарий «UTG+1 против UTG» разобран в разделе «Теория покера → GTO-чарты».
            В реальной GTO-стратегии многие руки играются смешанно (часть комбинаций — рейз, часть — фолд/колл).
          </p>
        </div>
      </ScenarioCard>
    </TrainerShell>
  )
}

// Экспорт утилиты для калькулятора/симулятора
export { classFor }
