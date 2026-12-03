// Тесты режима экзамена симулятора Holdem (SimulatorView):
// генераторы сценариев заданного типа, ривер в постфлопе, сбалансированный экзамен, засчёт ответов.
import { fullDeck } from '../src/lib/poker/cards'
import {
  SimScenarioBase, SimAction,
  genSimScenario, genSimScenarioOf, genSimExam,
  genOpenScenario, genVsRaiseScenario, genPostflopScenario,
  isSimActionCorrect,
} from '../src/lib/poker/training'

let failures = 0
function assert(cond: boolean, msg: string) {
  if (!cond) {
    failures++
    console.error('FAIL:', msg)
  }
}

function validateScenario(sc: SimScenarioBase, tag: string) {
  assert(sc.hero.length === 2, `${tag}: 2 карты руки`)
  assert(sc.pot > 0 && sc.stack > 0, `${tag}: банк и стек положительные`)
  assert(['fold', 'call', 'raise'].includes(sc.correctAction), `${tag}: корректный correctAction (${sc.correctAction})`)
  assert(sc.actionLabels.fold.length > 0, `${tag}: подпись фолда`)
  assert(sc.prompt.length > 10, `${tag}: prompt заполнен`)
  assert(sc.explanation.length > 10, `${tag}: объяснение заполнено`)
  assert(sc.detail.length >= 2, `${tag}: детали заполнены`)
  if (sc.kind === 'postflop') {
    assert(sc.board !== undefined && [3, 4, 5].includes(sc.board!.length), `${tag}: доска флоп/терн/ривер (${sc.board?.length})`)
    assert(sc.bet > 0, `${tag}: постфлоп — есть ставка для колла`)
  } else {
    assert(sc.board === undefined, `${tag}: префлоп — без доски`)
  }
}

// ---------- 1. Базовые генераторы (после добавления улицы не сломались) ----------

{
  for (let i = 0; i < 30; i++) {
    validateScenario(genOpenScenario(), `open#${i}`)
    validateScenario(genVsRaiseScenario(), `vsRaise#${i}`)
    validateScenario(genPostflopScenario(), `postflop#${i}`)
  }
}

// ---------- 2. genSimScenarioOf: улица постфлопа соблюдается ----------

{
  for (const street of [3, 4, 5] as const) {
    for (let i = 0; i < 15; i++) {
      const sc = genSimScenarioOf('postflop', street)
      validateScenario(sc, `of-flop${street}#${i}`)
      assert(sc.board!.length === street, `of-flop${street}#${i}: доска ${sc.board!.length} карт`)
    }
  }
  for (const kind of ['open', 'vsRaise'] as const) {
    const sc = genSimScenarioOf(kind)
    validateScenario(sc, `of-${kind}`)
    assert(sc.kind === kind, `of-${kind}: kind=${sc.kind}`)
  }
}

// ---------- 3. Ривер: подписи и экономика корректны ----------

{
  let sawRiver = 0
  for (let i = 0; i < 60 && sawRiver < 10; i++) {
    const sc = genSimScenarioOf('postflop', 5)
    if (sc.board!.length === 5) sawRiver++
    assert(sc.prompt.length > 10, `river#${i}: prompt`)
    // требуемое эквити в тексте соответствует ставке и банку
    const req = Math.round((sc.bet / (sc.pot + 2 * sc.bet)) * 1000) / 10
    assert(sc.detail.some((d) => d.includes(`${req}%`)), `river#${i}: требуемое эквити ${req}% в разборе`)
  }
  assert(sawRiver >= 10, `ривер генерируется (${sawRiver}/60 попыток — должен быть 100%)`)
}

// ---------- 4. Экзамен: состав сбалансирован, порядок перемешан ----------

{
  for (const len of [5, 10, 20] as const) {
    const q = genSimExam(len)
    assert(q.length === len, `экзамен ${len}: длина ${q.length}`)
    const per = len / 5
    const counts = { open: 0, vsRaise: 0, postflop: 0 }
    const streets = new Map<number, number>()
    q.forEach((sc, i) => {
      validateScenario(sc, `exam${len}#${i}`)
      if (sc.kind === 'postflop') {
        counts.postflop++
        streets.set(sc.board!.length, (streets.get(sc.board!.length) ?? 0) + 1)
      } else if (sc.kind === 'open') counts.open++
      else counts.vsRaise++
    })
    assert(counts.open === per && counts.vsRaise === per, `экзамен ${len}: open/vsRaise по ${per} (open=${counts.open}, vsRaise=${counts.vsRaise})`)
    assert(counts.postflop === per * 3, `экзамен ${len}: постфлопов ${per * 3}`)
    assert(streets.get(3) === per && streets.get(4) === per && streets.get(5) === per, `экзамен ${len}: флоп/терн/ривер поровну (${[...streets].map(([k, v]) => k + ':' + v).join(', ')})`)
  }
  // в одной раздаче карты не пересекаются (герой vs доска), рука — 2 разные карты
  for (let trial = 0; trial < 30; trial++) {
    const q = genSimExam(20)
    q.forEach((sc, i) => {
      const all = [...sc.hero, ...(sc.board ?? [])]
      const keys = all.map((c) => c.r + '-' + c.s)
      assert(new Set(keys).size === keys.length, `экзамен 20 (попытка ${trial}, #${i}): карты раздачи уникальны`)
      assert(all.length >= 2, `экзамен 20 (попытка ${trial}, #${i}): минимум 2 карты`)
    })
  }
}

// ---------- 5. Распределение обычного генератора не изменилось ----------

{
  let open = 0, vsRaise = 0, postflop = 0
  for (let i = 0; i < 300; i++) {
    const sc = genSimScenario()
    validateScenario(sc, `gen#${i}`)
    if (sc.kind === 'open') open++
    else if (sc.kind === 'vsRaise') vsRaise++
    else postflop++
  }
  assert(postflop > 90, `постфлоп-сценариев большинство (${postflop}/300)`)
  assert(open > 60 && vsRaise > 40, `префлоп-типы присутствуют (open=${open}, vsRaise=${vsRaise})`)
}

// ---------- 6. isSimActionCorrect: микс-альтернатива засчитывается ----------

{
  const base = { correctAction: 'call' as SimAction }
  assert(isSimActionCorrect(base, 'call'), 'isCorrect: основной ответ')
  assert(isSimActionCorrect({ ...base, altAction: 'raise' }, 'raise'), 'isCorrect: альтернатива')
  assert(!isSimActionCorrect(base, 'raise'), 'isCorrect: неверный ответ')
  assert(!isSimActionCorrect(base, null), 'isCorrect: null неверно')
}

// ---------- 7. Дека: генераторы не мутируют fullDeck ----------

{
  const before = fullDeck().map((c) => c.r + '-' + c.s).join(',')
  genSimExam(20)
  genSimScenario()
  const after = fullDeck().map((c) => c.r + '-' + c.s).join(',')
  assert(before === after, 'fullDeck не мутируется')
}

console.log(failures === 0 ? 'PASS: все проверки test-sim-exam пройдены' : `FAIL: ${failures} ошибок`)
if (failures > 0) process.exit(1)
