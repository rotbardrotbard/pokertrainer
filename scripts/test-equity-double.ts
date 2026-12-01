// Проверка Monte-Carlo эквити на двух досках: Омаха 3/4/5 карт (omaha3d2/omaha4d2/omaha5d2),
// а также обратная совместимость однодосочных игр и оценка руки из 3 карт.
import { parseCard, Card, fullDeck } from '../src/lib/poker/cards'
import { simulateEquity, recommendedIterations } from '../src/lib/poker/equity'
import { bestOmahaScoreFast } from '../src/lib/poker/omahaSim'
import { bestOmahaHand } from '../src/lib/poker/omaha'
import { handInRange, omahaRangeThreshold, ploRangeScore } from '../src/lib/poker/handRanges'

let failures = 0
function assert(cond: boolean, msg: string) {
  if (!cond) {
    failures++
    console.error('FAIL:', msg)
  } else {
    console.log('ok:', msg)
  }
}
const pc = (s: string) => parseCard(s) as Card
const eq = (r: { win: number; tie: number }) => r.win + r.tie / 2

// детерминированный ГПСЧ для воспроизводимости
function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// 1. Натс на обеих досках = 100% (по каждой доске тоже)
{
  const r = simulateEquity({
    game: 'omaha4d2',
    hero: [pc('As'), pc('Ks'), pc('Qd'), pc('Jd')],
    board: [],
    boards: [
      [pc('Qs'), pc('Js'), pc('Ts'), pc('2c'), pc('3d')], // роял-флеш (AsKs + QsJsTs)
      [pc('Td'), pc('9d'), pc('8d'), pc('2h'), pc('3c')], // Q-хай стрит-флеш (QdJd + Td9d8d) — натс
    ],
    opponents: 1,
    iterations: 300,
  })
  assert(Math.abs(eq(r) - 1) < 1e-9, `omaha4d2 натс на обеих досках = 100%, получено ${(eq(r) * 100).toFixed(1)}%`)
  assert(!!r.boardResults && Math.abs(eq(r.boardResults[0]) - 1) < 1e-9 && Math.abs(eq(r.boardResults[1]) - 1) < 1e-9, 'обе доски: 100% полбанка')
}

// 2. Инварианты двух досок: суммы, согласованность total с усреднением досок
{
  const r = simulateEquity({
    game: 'omaha5d2',
    hero: [pc('Ah'), pc('Kh'), pc('Qd'), pc('Jd'), pc('Ts')],
    board: [],
    boards: [
      [pc('2c'), pc('7d'), pc('9h')],
      [pc('3s'), pc('8c'), pc('Qh')],
    ],
    opponents: 2,
    iterations: 1500,
    rand: seeded(12345),
  })
  assert(Math.abs(r.win + r.tie + r.lose - 1) < 1e-9, 'omaha5d2: win+tie+lose = 1')
  const b1 = r.boardResults![0]
  const b2 = r.boardResults![1]
  assert(Math.abs(b1.win + b1.tie + b1.lose - 1) < 1e-9, 'доска 1: сумма = 1')
  assert(Math.abs(b2.win + b2.tie + b2.lose - 1) < 1e-9, 'доска 2: сумма = 1')
  const avg = (eq(b1) + eq(b2)) / 2
  assert(Math.abs(eq(r) - avg) < 1e-9, `итог = среднее досок (${(eq(r) * 100).toFixed(2)}% vs ${(avg * 100).toFixed(2)}%)`)
  console.log(`omaha5d2 постфлоп 2 оппонента: итог ${(eq(r) * 100).toFixed(1)}%, доски ${(eq(b1) * 100).toFixed(1)}% / ${(eq(b2) * 100).toFixed(1)}%`)
}

// 3. omaha3d2: рука из 3 карт, префлоп vs 1 случайный — симметрия ≈ 50%
{
  const r = simulateEquity({
    game: 'omaha3d2',
    hero: [pc('Ah'), pc('Kh'), pc('Qd')],
    board: [],
    boards: [[], []],
    opponents: 1,
    iterations: 4000,
    rand: seeded(777),
  })
  console.log(`omaha3d2 AKQ префлоп vs 1: ${(eq(r) * 100).toFixed(1)}%`)
  assert(Math.abs(r.win + r.tie + r.lose - 1) < 1e-9, 'omaha3d2: сумма = 1')
  assert(eq(r) > 0.55 && eq(r) < 0.72, `omaha3d2 AKQ vs случайная в разумных пределах, получено ${(eq(r) * 100).toFixed(1)}%`)
}

// 4. Роли: натс на обеих досках против фиксированного слабого оппонента — 100%, наоборот — 0%
{
  const hero = [pc('As'), pc('Ks'), pc('Qd'), pc('Jd')]
  const boards: [Card[], Card[]] = [
    [pc('Qs'), pc('Js'), pc('Ts'), pc('2c'), pc('3d')], // роял героя
    [pc('Td'), pc('9d'), pc('8d'), pc('2h'), pc('3c')], // Q-хай стрит-флеш героя — натс
  ]
  const weak = [pc('4h'), pc('5h'), pc('6d'), pc('7c')]
  const strong = eq(simulateEquity({
    game: 'omaha4d2', hero, board: [], boards,
    opponents: 1, iterations: 1500, villainCards: weak, rand: seeded(42),
  }))
  const weakSide = eq(simulateEquity({
    game: 'omaha4d2', hero: weak, board: [], boards,
    opponents: 1, iterations: 1500, villainCards: hero, rand: seeded(42),
  }))
  console.log(`omaha4d2 натс vs слабая: ${(strong * 100).toFixed(1)}%, наоборот: ${(weakSide * 100).toFixed(1)}%`)
  assert(strong > weakSide + 0.5, 'натс на обеих досках полностью доминирует слабую руку')
  assert(Math.abs(strong + weakSide - 1) < 0.02, `симметрия ролей: сумма ≈ 1 (${(strong + weakSide).toFixed(3)})`)
}

// 5. Монотонность по оппонентам (две доски, префлоп)
{
  const hero = [pc('Ah'), pc('Kh'), pc('Qd'), pc('Jd')]
  const e1 = eq(simulateEquity({ game: 'omaha4d2', hero, board: [], boards: [[], []], opponents: 1, iterations: 2500, rand: seeded(1001) }))
  const e4 = eq(simulateEquity({ game: 'omaha4d2', hero, board: [], boards: [[], []], opponents: 4, iterations: 2500, rand: seeded(1002) }))
  const e8 = eq(simulateEquity({ game: 'omaha4d2', hero, board: [], boards: [[], []], opponents: 8, iterations: 2500, rand: seeded(1003) }))
  console.log(`omaha4d2 AA-рука: vs1 ${e1.toFixed(3)}, vs4 ${e4.toFixed(3)}, vs8 ${e8.toFixed(3)}`)
  assert(e1 > e4 && e4 > e8, 'две доски: эквити падает с ростом числа оппонентов')
  assert(e8 > 0.08 && e8 < 0.45, `omaha4d2 vs 8 разумно, получено ${e8.toFixed(3)}`)
}

// 6. Диапазоны на двух досках: против премиум-диапазона эквити ниже, чем против случайных
{
  const hero = [pc('Ah'), pc('Kh'), pc('Qd'), pc('Jd')]
  const boards: [Card[], Card[]] = [[pc('2c'), pc('7d'), pc('9s')], [pc('3d'), pc('8c'), pc('Th')]]
  const vsRandom = eq(simulateEquity({ game: 'omaha4d2', hero, board: [], boards, opponents: 1, iterations: 2500, rand: seeded(2001) }))
  const vsPremium = eq(simulateEquity({
    game: 'omaha4d2', hero, board: [], boards, opponents: 1, iterations: 2500, rand: seeded(2002),
    villainFilter: (h) => handInRange('omaha4d2', h, 8),
  }))
  console.log(`omaha4d2: vs random ${vsRandom.toFixed(3)}, vs premium(8%) ${vsPremium.toFixed(3)}`)
  assert(vsPremium < vsRandom - 0.03, 'две доски: против премиум-диапазона эквити ниже')
}

// 7. Оценка руки из 3 карт (bestOmahaScoreFast) совпадает с перебором bestOmahaHand
{
  const deck = fullDeck()
  let mismatches = 0
  const rnd = seeded(97531)
  const N = 400
  for (let i = 0; i < N; i++) {
    // 8 различных карт: 3 в руку, 5 на доску
    const idx: number[] = []
    while (idx.length < 8) {
      const v = Math.floor(rnd() * 52)
      if (idx.indexOf(v) < 0) idx.push(v)
    }
    const toCard = (v: number): Card => ({ r: (v % 13) + 2, s: Math.floor(v / 13) })
    const hole = idx.slice(0, 3).map(toCard)
    const board = idx.slice(3).map(toCard)
    const fast = bestOmahaScoreFast(hole, board)
    const slow = bestOmahaHand(hole, board).score
    if (fast !== slow) mismatches++
  }
  assert(mismatches === 0, `bestOmahaScoreFast для 3 карт совпадает с перебором (${N} раздач)`)
}

// 8. Калибровка «топ N%» для Омахи 3 карты
{
  for (const pct of [10, 25, 50]) {
    const th = omahaRangeThreshold('omaha3d2', pct)
    let pass = 0
    const N = 20000
    let seed = 4242
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    for (let i = 0; i < N; i++) {
      const idx: number[] = []
      while (idx.length < 3) {
        const v = Math.floor(rnd() * 52)
        if (idx.indexOf(v) < 0) idx.push(v)
      }
      const hand = idx.map((v) => ({ r: (v % 13) + 2, s: Math.floor(v / 13) }))
      if (ploRangeScore(hand) >= th) pass++
    }
    const frac = (pass / N) * 100
    console.log(`omaha3 порог ${pct}%: фактическая доля ${frac.toFixed(1)}%`)
    assert(Math.abs(frac - pct) < 2, `omaha3 калибровка ${pct}% в пределах ±2 п.п.`)
  }
}

// 9. Производительность: omaha5d2, 4 оппонента с диапазоном — укладывается в разумное время
{
  const iters = recommendedIterations('omaha5d2', 4)
  const t0 = Date.now()
  const r = simulateEquity({
    game: 'omaha5d2',
    hero: [pc('Ah'), pc('Kh'), pc('Qd'), pc('Jd'), pc('Ts')],
    board: [],
    boards: [[pc('2c'), pc('7d'), pc('9s')], [pc('3d'), pc('8c'), pc('Th')]],
    opponents: 4,
    iterations: iters,
    villainFilter: (x) => handInRange('omaha5d2', x, 25),
    rand: seeded(31337),
  })
  const dt = Date.now() - t0
  console.log(`omaha5d2 vs 4 (топ-25%, ${iters} итераций): ${(eq(r) * 100).toFixed(1)}% за ${dt} мс`)
  assert(Math.abs(r.win + r.tie + r.lose - 1) < 1e-9, 'omaha5d2 с диапазоном: сумма = 1')
  assert(!isNaN(eq(r)), 'нет NaN')
  assert(dt < 5000, `производительность omaha5d2 (${dt} мс)`)
}

// 10. Обратная совместимость однодосочных игр не изменилась
{
  const r = simulateEquity({
    game: 'omaha4',
    hero: [pc('Ah'), pc('Kh'), pc('Qh'), pc('Jh')],
    board: [pc('Th'), pc('9h'), pc('8h'), pc('2c'), pc('3d')],
    opponents: 8,
    iterations: 300,
  })
  assert(Math.abs(eq(r) - 1) < 1e-9, `однодосочная omaha4 роял = 100%, получено ${(eq(r) * 100).toFixed(1)}%`)
  assert(!r.boardResults, 'однодосочная игра не содержит boardResults')
  const h = simulateEquity({
    game: 'holdem',
    hero: [pc('As'), pc('Ad')],
    board: [],
    opponents: 1,
    iterations: 3000,
    villainCards: [pc('Kh'), pc('Qh')],
  })
  assert(eq(h) > 0.78 && eq(h) < 0.86, `holdem AA vs KQs ≈ 82%, получено ${(eq(h) * 100).toFixed(1)}%`)
}

// 11. recommendedIterations: двухдосочные игры дают меньше итераций (дороже), все в разумных пределах
{
  const pairs: Array<[Parameters<typeof recommendedIterations>[0], number]> = [
    ['omaha3d2', 1], ['omaha4d2', 1], ['omaha5d2', 1], ['omaha5d2', 8], ['omaha4', 1],
  ]
  for (const [g, opp] of pairs) {
    const it = recommendedIterations(g, opp)
    console.log(`recommendedIterations(${g}, ${opp}) = ${it}`)
    assert(it >= 2000 && it <= 60000, `${g}: итерации в пределах [2000, 60000]`)
  }
  const single = recommendedIterations('omaha4', 1)
  const dbl = recommendedIterations('omaha4d2', 1)
  assert(dbl < single, `двухдосочная игра дешевле по итерациям (${dbl} < ${single})`)
}

if (failures === 0) {
  console.log('\nВСЕ ПРОВЕРКИ ПРОЙДЕНЫ')
} else {
  console.error(`\nПровалено проверок: ${failures}`)
  process.exit(1)
}
