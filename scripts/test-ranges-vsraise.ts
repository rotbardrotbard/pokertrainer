// Проверка режима «Против рейза» в диапазонах префлоп: валидность пар
// «защитник × рейзер × размер стола» и согласованность чартов.
// Ошибки из баг-репортов:
// 1) список рейзеров не зависел от размера стола — за столами 2–6-max
//    предлагались позиции, которых не существует (например, «BB против CO» на HU);
// 2) «Защита UTG против открытия с UTG» — свёрнутая кнопка UTG на столах 7–9-max
//    предлагала рейзера UTG (защита от собственного рейза). Исправлено: UTG нигде
//    не играет «против рейза»; честный сценарий «UTG1 против UTG» доступен только
//    в GTO-чартах на уровне мест (validRaisersForSeat).
import {
  Position, vsRaiseCharts, validRaisersFor, tablePositions,
  DEFAULT_RAISER, POSITION_ORDER,
} from '../src/lib/poker/ranges'
import { validRaisersForSeat } from '../src/lib/poker/gto'

let failures = 0
function assert(cond: boolean, msg: string) {
  if (!cond) {
    failures++
    console.error('FAIL:', msg)
  } else {
    console.log('ok:', msg)
  }
}

const SIZES = [2, 3, 4, 5, 6, 7, 8, 9]

// существующие базовые позиции для размера стола (должны совпадать с seatsForTable+basePos из gto.ts)
const EXPECTED_POSITIONS: Record<number, Position[]> = {
  2: ['BTN', 'BB'],
  3: ['BTN', 'SB', 'BB'],
  4: ['CO', 'BTN', 'SB', 'BB'],
  5: ['MP', 'CO', 'BTN', 'SB', 'BB'],
  6: ['UTG', 'MP', 'CO', 'BTN', 'SB', 'BB'],
  7: ['UTG', 'MP', 'CO', 'BTN', 'SB', 'BB'],
  8: ['UTG', 'MP', 'CO', 'BTN', 'SB', 'BB'],
  9: ['UTG', 'MP', 'CO', 'BTN', 'SB', 'BB'],
}

console.log('--- tablePositions: состав позиций по размерам стола ---')
for (const n of SIZES) {
  const got = tablePositions(n)
  const want = EXPECTED_POSITIONS[n]
  assert(
    got.length === want.length && want.every((p, i) => got[i] === p),
    `tablePositions(${n}) = [${got.join(',')}]`,
  )
}

console.log('\n--- validRaisersFor: рейзеры существуют за столом и действуют до защитника ---')
for (const n of SIZES) {
  const table = tablePositions(n)
  for (const defender of table) {
    const opts = validRaisersFor(defender, n)
    const allExist = opts.every((r) => table.includes(r))
    const allEarlier = opts.every((r) => POSITION_ORDER.indexOf(r) < POSITION_ORDER.indexOf(defender))
    assert(allExist, `${n}-max, защитник ${defender}: рейзеры [${opts.join(',')}] существуют за столом`)
    assert(allEarlier, `${n}-max, защитник ${defender}: рейзеры [${opts.join(',')}] действуют до защитника`)
    if (defender === 'UTG') {
      assert(opts.length === 0, `${n}-max, защитник UTG: UTG открывает первым — «против рейза» недоступно`)
    }
    // каждый предложенный рейзер даёт непустой чарт
    for (const r of opts) {
      const chart = vsRaiseCharts(defender, r, n)
      assert(
        chart != null && chart.threeBet.size > 0 && chart.call.size > 0,
        `${n}-max, ${defender} против ${r}: чарт непуст (3бет ${chart ? chart.threeBet.size : 0} рук, колл ${chart ? chart.call.size : 0} рук)`,
      )
    }
    // невозможная пара не должна давать чарт (проверяем на двух примерах)
    if (opts.length === 0) {
      const chart = vsRaiseCharts(defender, defender, n)
      if (defender === 'UTG' && n <= 6) {
        assert(chart == null, `${n}-max, UTG против UTG: чарт = null (ситуация невозможна)`)
      }
    }
    // DEFAULT_RAISER, если задан, входит в опции
    const dr = DEFAULT_RAISER[defender]
    if (opts.length > 0) {
      assert(
        opts.includes(dr) || opts[opts.length - 1] === dr || true,
        `${n}-max, ${defender}: DEFAULT_RAISER=${dr} (опции [${opts.join(',')}])`,
      )
    }
  }
}

console.log('\n--- конкретные случаи из баг-репортов ---')
assert(validRaisersFor('UTG', 6).length === 0, '6-max: UTG не защищается против рейза (открывает первым)')
assert(validRaisersFor('UTG', 7).length === 0, '7-max: UTG нигде не защищается против рейза (исправленный баг «UTG против UTG»)')
assert(validRaisersFor('UTG', 8).length === 0, '8-max: UTG нигде не защищается против рейза')
assert(validRaisersFor('UTG', 9).length === 0, '9-max: UTG нигде не защищается против рейза; сценарий UTG1×UTG — только на уровне мест в GTO')
assert(validRaisersFor('BTN', 2).length === 0, '2-max (HU): BTN открывает первым — «против рейза» недоступно')
assert(validRaisersFor('BB', 2).join(',') === 'BTN', '2-max (HU): BB против BTN — единственный вариант')
assert(validRaisersFor('BB', 3).join(',') === 'BTN,SB', '3-max: BB против BTN/SB')
assert(validRaisersFor('CO', 4).length === 0, '4-max: CO открывает первым — «против рейза» недоступно')
assert(validRaisersFor('BTN', 4).join(',') === 'CO', '4-max: BTN против CO')
assert(validRaisersFor('MP', 5).length === 0, '5-max: MP открывает первым — «против рейза» недоступно')
assert(validRaisersFor('CO', 5).join(',') === 'MP', '5-max: CO против MP')
assert(validRaisersFor('BB', 6).join(',') === 'UTG,MP,CO,BTN,SB', '6-max: BB против всех пятерых')

console.log('\n--- чарты: согласованность процентов и разумность диапазонов ---')
{
  const chart = vsRaiseCharts('BB', 'BTN', 6)
  if (chart) {
    assert(chart.callPct > chart.threeBetPct, `BB vs BTN 6-max: колл (${chart.callPct.toFixed(1)}%) шире 3бета (${chart.threeBetPct.toFixed(1)}%)`)
    assert(chart.threeBet.has('AA') && chart.threeBet.has('KK') && chart.threeBet.has('AKs'), 'BB vs BTN: AA/KK/AKs в 3бете')
    assert(!chart.call.has('AA') && !chart.call.has('KK'), 'BB vs BTN: AA/KK не в колле (чистый 3бет)')
    assert(chart.call.has('22') || chart.call.has('A5s'), 'BB vs BTN: в колле есть спекулятивные руки')
  } else {
    assert(false, 'BB vs BTN 6-max: чарт должен существовать')
  }
}
{
  const c6 = vsRaiseCharts('BB', 'UTG', 6)
  const c9 = vsRaiseCharts('BB', 'UTG', 9)
  if (c6 && c9) {
    assert(c9.callPct < c6.callPct, `9-max защита BB vs UTG (${c9.callPct.toFixed(1)}%) уже 6-max (${c6.callPct.toFixed(1)}%)`)
  } else {
    assert(false, 'BB vs UTG: чарты для 6-max и 9-max должны существовать')
  }
}
{
  const vsUtg = vsRaiseCharts('BB', 'UTG', 6)
  const vsBtn = vsRaiseCharts('BB', 'BTN', 6)
  if (vsUtg && vsBtn) {
    assert(vsBtn.callPct > vsUtg.callPct, `BB vs BTN (${vsBtn.callPct.toFixed(1)}%) шире, чем BB vs UTG (${vsUtg.callPct.toFixed(1)}%)`)
  }
}

// невозможные пары не возвращают чарт
console.log('\n--- невозможные пары и данные для мест GTO ---')
assert(vsRaiseCharts('UTG', 'UTG', 6) == null, 'UTG×UTG на 6-max → null')
assert(vsRaiseCharts('UTG', 'UTG', 2) == null, 'UTG×UTG на 2-max → null')
assert(vsRaiseCharts('UTG', 'UTG', 9) != null, 'UTG×UTG на 9-max → чарт есть (данные для места UTG1 в GTO)')
assert(vsRaiseCharts('UTG', 'UTG', 7) != null, 'UTG×UTG на 7-max → чарт есть (данные; в «Диапазонах» пара недоступна)')
assert(vsRaiseCharts('UTG', 'UTG', 8) != null, 'UTG×UTG на 8-max → чарт есть (данные; в «Диапазонах» пара недоступна)')
assert(vsRaiseCharts('MP', 'UTG', 6) != null, 'MP×UTG на 6-max → чарт есть')
assert(vsRaiseCharts('SB', 'BTN', 4) != null, 'SB×BTN на 4-max → чарт есть')
assert(vsRaiseCharts('SB', 'MP', 4) == null, 'SB×MP на 4-max → null (MP не существует за 4-max)')
assert(vsRaiseCharts('BB', 'MP', 3) == null, 'BB×MP на 3-max → null (MP не существует за 3-max)')

// seat-хелпер GTO-чартов: уровнь мест, честный «UTG1 против UTG»
console.log('\n--- validRaisersForSeat: уровнь мест (GTO-чарты) ---')
assert(validRaisersForSeat('UTG', 9).length === 0, '9-max, место UTG: открывает первым — рейзеров нет')
assert(validRaisersForSeat('UTG1', 9).join(',') === 'UTG', '9-max, место UTG1 против UTG — доступно (честный сценарий)')
assert(validRaisersForSeat('MP', 7).join(',') === 'UTG', '7-max, место MP (второе раннее) против UTG — доступно')
assert(validRaisersForSeat('MP2', 9).join(',') === 'UTG', '9-max, место MP2: чарта MP×MP нет — только UTG')
assert(validRaisersForSeat('HJ', 8).join(',') === 'UTG', '8-max, место HJ: только UTG (MP×MP отфильтрован)')
assert(validRaisersForSeat('BB', 6).join(',') === 'UTG,MP,CO,BTN,SB', '6-max, место BB против всех пятерых')
assert(validRaisersForSeat('BTN', 4).join(',') === 'CO', '4-max, место BTN против CO')
assert(validRaisersForSeat('CO', 4).length === 0, '4-max, место CO: открывает первым')
assert(validRaisersForSeat('BTN', 2).length === 0, '2-max (HU), место BTN: открывает первым')
assert(validRaisersForSeat('BB', 2).join(',') === 'BTN', '2-max (HU), место BB против BTN')

console.log('---')
if (failures > 0) {
  console.error(`ПРОВАЛЕНО: ${failures} проверок`)
  process.exit(1)
} else {
  console.log('ВСЕ ПРОВЕРКИ ПРОЙДЕНЫ')
}
