// Monte Carlo расчёт эквити: Холдем и Омаха (3/4/5 карт, одна или две доски),
// 1–8 оппонентов, с поддержкой диапазонов оппонентов
// (rejection sampling из свободного хвоста колоды).
// Две доски (omaha3d2 / omaha4d2 / omaha5d2): каждая доска — половина банка,
// руки оппонентов играют на обеих досках; итоговое эквити — среднее по доскам.
import { Card, fullDeck, cardToCode } from './cards'
import { evaluate7 } from './evaluator'
import { bestOmahaScoreFast } from './omahaSim'
import { HOLE_COUNT, isDoubleBoard } from './handRanges'
import type { GameKind } from './handRanges'

export interface BoardOutcome {
  win: number
  tie: number
  lose: number
}

export interface EquityResult {
  win: number
  tie: number
  lose: number
  iterations: number
  heroCats: number[] // счётчик финальных категорий руки героя (0..8)
  /** increment'ов heroCats на итерацию (1 на одну доску, 2 на две доски) */
  heroCatsPerIter?: number
  /** для двух досок: исход по каждой доске отдельно (win + tie/2 = доля полбанка) */
  boardResults?: [BoardOutcome, BoardOutcome]
}

const CATS_BASE = 15 ** 5 // категории упакованы как cat*15^5 + tiebreak

/** Быстрое частичное перемешивание: первые need элементов deck — случайная выборка */
function sampleFrom(deck: Card[], need: number, rand: () => number): void {
  const len = deck.length
  for (let i = 0; i < need; i++) {
    const j = i + Math.floor(rand() * (len - i))
    const tmp = deck[i]
    deck[i] = deck[j]
    deck[j] = tmp
  }
}

export interface SimOptions {
  game?: GameKind // по умолчанию 'holdem'
  hero: Card[]
  board: Card[] // одна доска (для однодосочных игр); при boards игнорируется
  opponents: number // 1..8
  iterations: number
  /** две доски (для omaha3d2/omaha4d2/omaha5d2); каждая достраивается до 5 карт */
  boards?: [Card[], Card[]]
  /** фиксированные карты оппонента (для калькулятора) — только на 1 оппонента */
  villainCards?: Card[] | null
  /** фильтр допустимых рук оппонента (диапазон); применяется к каждому оппоненту */
  villainFilter?: (h: Card[]) => boolean
  /** индивидуальные фильтры по оппонентам (villainFilters[i] для i-го оппонента) */
  villainFilters?: ((h: Card[]) => boolean)[]
  rand?: () => number
}

/** Оценка силы руки на данной доске (одинаковый формат score для всех игр). */
function scoreOn(game: GameKind, hand: Card[], boardFull: Card[]): number {
  if (game === 'holdem') {
    return evaluate7([hand[0], hand[1], boardFull[0], boardFull[1], boardFull[2], boardFull[3], boardFull[4]]).score
  }
  return bestOmahaScoreFast(hand, boardFull)
}

/**
 * Синхронная симуляция. deck мутирует (частичное перемешивание) — каждый вызов строит новый deck.
 * Ограничение: villainCards применяется только при opponents === 1.
 * Диапазонный отбор: рука каждого оппонента набирается из свободного хвоста колоды;
 * кандидаты вне диапазона не «сгорают», а остаются в ротации — распределение остаётся равномерным.
 * Две доски: одна рука оппонента играет на обеих досках; исход агрегируется по полбанкам.
 */
export function simulateEquity(opts: SimOptions): EquityResult {
  const game = opts.game ?? 'holdem'
  const hc = HOLE_COUNT[game]
  const double = isDoubleBoard(game)
  const hero = opts.hero
  const b1partial = double ? opts.boards?.[0] ?? [] : opts.board
  const b2partial = double ? opts.boards?.[1] ?? [] : []
  const { opponents, iterations } = opts
  const rand = opts.rand ?? Math.random
  const useFixed = !!opts.villainCards && opponents === 1
  const filters = opts.villainFilters
  const useFilter = (!!opts.villainFilter || !!filters) && !useFixed

  const known = new Set<string>()
  for (const c of [...hero, ...b1partial, ...b2partial]) known.add(cardToCode(c))
  if (useFixed) for (const c of opts.villainCards!) known.add(cardToCode(c))

  const deck = fullDeck().filter((c) => !known.has(cardToCode(c)))
  const needB1 = 5 - b1partial.length
  const needB2 = double ? 5 - b2partial.length : 0
  const needBoard = needB1 + needB2
  const len = deck.length

  // без диапазона: выборка доски/досок + сразу всех рук; с диапазоном: выборка только доски/досок
  const noRange = !useFilter
  const baseNeed = needBoard + (noRange && !useFixed ? opponents * hc : 0)

  const boardFull: Card[] = new Array(5)
  for (let i = 0; i < b1partial.length; i++) boardFull[i] = b1partial[i]
  const boardFull2: Card[] = double ? new Array(5) : []
  for (let i = 0; i < b2partial.length; i++) boardFull2[i] = b2partial[i]

  // исходы считаются по каждой доске отдельно (доска = полбанка)
  let w1 = 0, t1 = 0, l1 = 0
  let w2 = 0, t2 = 0, l2 = 0
  const heroCats = new Array(9).fill(0)
  const vil: Card[] = new Array(hc)
  const MAX_ATTEMPTS = 200

  for (let it = 0; it < iterations; it++) {
    if (baseNeed > 0) sampleFrom(deck, baseNeed, rand)
    for (let i = 0; i < needB1; i++) boardFull[b1partial.length + i] = deck[i]
    for (let i = 0; i < needB2; i++) boardFull2[b2partial.length + i] = deck[needB1 + i]

    const heroScore = scoreOn(game, hero, boardFull)
    heroCats[Math.floor(heroScore / CATS_BASE)]++
    const heroScore2 = double ? scoreOn(game, hero, boardFull2) : -1
    if (double) heroCats[Math.floor(heroScore2 / CATS_BASE)]++

    let bestOpp = -1
    let bestOpp2 = -1
    let tailPtr = baseNeed // consumed accepted hands within [baseNeed, len)
    for (let o = 0; o < opponents; o++) {
      if (useFixed) {
        for (let i = 0; i < hc; i++) vil[i] = opts.villainCards![i]
      } else if (noRange) {
        const vi = needBoard + o * hc
        for (let k = 0; k < hc; k++) vil[k] = deck[vi + k]
      } else {
        // рука из свободного хвоста с отбраковкой вне диапазона
        const freeAll = len - tailPtr
        let ok = false
        for (let att = 0; att < MAX_ATTEMPTS && !ok && freeAll >= hc; att++) {
          for (let i = 0; i < hc; i++) {
            const j = tailPtr + i + Math.floor(rand() * (freeAll - i))
            const tmp = deck[tailPtr + i]
            deck[tailPtr + i] = deck[j]
            deck[j] = tmp
          }
          for (let i = 0; i < hc; i++) vil[i] = deck[tailPtr + i]
          const f = filters && filters[o] ? filters[o] : opts.villainFilter!
          if (f(vil)) ok = true
        }
        // принятая рука «сгорает» из ротации; при неудаче после MAX_ATTEMPTS — как есть (крайне редко)
        if (freeAll >= hc) tailPtr += hc
      }
      const vScore = scoreOn(game, vil, boardFull)
      if (vScore > bestOpp) bestOpp = vScore
      if (double) {
        const vScore2 = scoreOn(game, vil, boardFull2)
        if (vScore2 > bestOpp2) bestOpp2 = vScore2
      }
    }

    if (heroScore > bestOpp) w1++
    else if (heroScore === bestOpp) t1++
    else l1++
    if (double) {
      if (heroScore2 > bestOpp2) w2++
      else if (heroScore2 === bestOpp2) t2++
      else l2++
    }
  }

  const iters = iterations || 1
  if (!double) {
    return {
      win: w1 / iters,
      tie: t1 / iters,
      lose: l1 / iters,
      iterations,
      heroCats,
      heroCatsPerIter: 1,
    }
  }
  return {
    win: (w1 + w2) / (2 * iters),
    tie: (t1 + t2) / (2 * iters),
    lose: (l1 + l2) / (2 * iters),
    iterations,
    heroCats,
    heroCatsPerIter: 2,
    boardResults: [
      { win: w1 / iters, tie: t1 / iters, lose: l1 / iters },
      { win: w2 / iters, tie: t2 / iters, lose: l2 / iters },
    ],
  }
}

/** Точный подсчёт аутсов: сколько карт из колоды дают герою победу против руки оппонента. */
export function countOuts(hero: Card[], villain: Card[], board: Card[]): { outs: Card[]; heroAheadNow: boolean } {
  const known = new Set<string>()
  for (const c of [...hero, ...villain, ...board]) known.add(cardToCode(c))
  const deck = fullDeck().filter((c) => !known.has(cardToCode(c)))

  const heroNow = evaluate7([...hero, ...board])
  const vilNow = evaluate7([...villain, ...board])
  const heroAheadNow = heroNow.score > vilNow.score

  const outs: Card[] = []
  for (const c of deck) {
    const h7 = [...hero, ...board, c]
    const v7 = [...villain, ...board, c]
    if (evaluate7(h7).score > evaluate7(v7).score) outs.push(c)
  }
  return { outs, heroAheadNow }
}

/** Рекомендуемое число итераций (баланс точности и скорости). */
export function recommendedIterations(game: GameKind, opponents: number): number {
  if (game === 'holdem') return 30000
  // Омаха: бюджет ~6 млн вызовов score5; на итерацию (1+opponents) оценок по 30–60 комбинаций.
  // Двухдосочные игры вдвое дороже: обе доски оцениваются для героя и каждого оппонента.
  const hc = HOLE_COUNT[game]
  const combosPerEval = hc === 3 ? 30 : hc === 4 ? 60 : 50
  const doubleFactor = isDoubleBoard(game) ? 2 : 1
  const budget = 6_000_000
  return Math.max(2000, Math.min(60000, Math.round(budget / ((1 + opponents) * combosPerEval * doubleFactor))))
}
