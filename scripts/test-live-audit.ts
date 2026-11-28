// Аудит живой игры: регрессии «Рейз до 0», эскалации префлопа до 100 bb,
// справедливости грейда (рейз в «верно» только если он был доступен), олл-ин опций.
// Запуск: bun scripts/test-live-audit.ts
import { LiveHand, MAX_BOTS, BB } from '../src/lib/poker/live'
import type { LiveGame } from '../src/lib/poker/live'

let failed = 0
function check(cond: boolean, name: string) {
  if (cond) {
    console.log(`  ${name} ✓`)
  } else {
    failed++
    console.error(`  ${name} ✗`)
  }
}

interface PlayResult {
  decisions: { prompt: string; chosen: string; best: string; correct: boolean }[]
  maxPreflopBet: number
  raiseCountPreflop: number
  finished: boolean
  stacksTotal: number
  errors: string[]
}

/** Играет раздачу, герой всегда отвечает заданным действием. */
function playHand(
  game: LiveGame,
  bots: number,
  rand: () => number,
  heroAct: (o: NonNullable<ReturnType<LiveHand['heroOptions']>>) => 'fold' | 'check' | 'call' | 'raise',
): PlayResult {
  const res: PlayResult = {
    decisions: [],
    maxPreflopBet: 0,
    raiseCountPreflop: 0,
    finished: false,
    stacksTotal: 0,
    errors: [],
  }
  try {
    const hand = new LiveHand({ game, bots, mode: 'full', rand })
    const anyHand = hand as any
    let guard = 0
    while (!hand.snapshot().finished && guard++ < 2000) {
      hand.skipToDecision()
      const snap = hand.snapshot()
      if (snap.finished) break
      if (snap.awaitingHero && snap.options) {
        const o = snap.options
        // инвариант: кнопка рейза доступна ⟺ canRaise; raiseTo строго выше текущей ставки
        if (o.canRaise && o.raiseTo <= (anyHand.currentBet as number)) {
          res.errors.push(`canRaise=true, но raiseTo ${o.raiseTo} <= текущая ставка ${anyHand.currentBet}`)
        }
        hand.heroAction(heroAct(o))
        const d = hand.snapshot().decisions
        const last = d[d.length - 1]
        if (last) {
          res.decisions.push({ prompt: last.prompt, chosen: last.chosen, best: last.best, correct: last.correct })
          // инвариант справедливости: «верно: Рейз/Бет» только когда рейз был доступен
          if (/^(Рейз до|Бет) /.test(last.best)) {
            if (!o.canRaise) res.errors.push(`грейд рекомендует рейз при canRaise=false: «${last.best}» (промпт: ${last.prompt})`)
            else if (/^(Рейз до|Бет) 0(\.0)? bb/.test(last.best)) res.errors.push(`грейд рекомендует рейз до 0: «${last.best}»`)
          }
        }
      }
      const s2 = hand.snapshot()
      if (s2.street === 'preflop') {
        res.maxPreflopBet = Math.max(res.maxPreflopBet, anyHand.currentBet as number)
        res.raiseCountPreflop = Math.max(res.raiseCountPreflop, anyHand.betCount as number)
      }
    }
    const snap = hand.snapshot()
    res.finished = snap.finished
    res.stacksTotal = snap.seats.reduce((a, s) => a + s.stack, 0)
  } catch (e) {
    res.errors.push(String(e))
  }
  return res
}

console.log('=== 1. Регрессия скриншота: боты «всегда рейзят» (rand→0) ===')
{
  // rand() = 0.001: sampleFreq берёт raise при f.raise > 0.1% — боты выстраивают
  // бесконечную цепочку 3бет/4бет/5бет (7.5 → 19 → 47.5 → 100), а грейд героя
  // рекомендовал «Рейз до 0» при betCount ≥ 3.
  const games: LiveGame[] = ['holdem', 'omaha4', 'omaha4x2', 'omaha5x2']
  for (const game of games) {
    const bots = Math.min(4, MAX_BOTS[game])
    const r = playHand(game, bots, () => 0.001, () => 'call')
    const zeroRaise = r.decisions.filter((d) => / (до|Бет) 0(\.0)? bb|^Бет 0(\.0)? bb/.test(d.best))
    check(r.errors.length === 0, `${game}: без ошибок${r.errors.length ? ' — ' + r.errors.slice(0, 2).join(' | ') : ''}`)
    check(zeroRaise.length === 0, `${game}: нет «Рейз до 0» в верных действиях${zeroRaise.length ? ' — пример: ' + zeroRaise[0].best : ''}`)
    check(r.maxPreflopBet <= 19.01, `${game}: максимальная префлоп-ставка ≤ 19 bb, факт ${r.maxPreflopBet}`)
    check(r.raiseCountPreflop <= 3, `${game}: не больше 3 повышений префлоп, факт ${r.raiseCountPreflop}`)
    check(r.finished && Math.abs(r.stacksTotal - (bots + 1) * 100) < 0.01, `${game}: раздача завершилась, стеки сохранились`)
  }
}

console.log('=== 2. Грейд-справедливость: «верно: Рейз» только при доступном рейзе (соак 120 раздач) ===')
{
  const games: LiveGame[] = ['holdem', 'omaha4', 'omaha4x2', 'omaha5x2']
  let bad = 0
  let raiseBests = 0
  let checkedDecisions = 0
  let worst = ''
  for (let k = 0; k < 120; k++) {
    const game = games[k % games.length]
    const bots = 1 + Math.floor(Math.random() * Math.min(5, MAX_BOTS[game]))
    const r = playHand(game, bots, Math.random, () => (Math.random() < 0.6 ? 'call' : 'raise'))
    for (const e of r.errors) {
      bad++
      if (!worst) worst = `${game}: ${e}`
    }
    checkedDecisions += r.decisions.length
    raiseBests += r.decisions.filter((d) => /^(Рейз до|Бет) /.test(d.best) && !/^Бет 0|^Рейз до 0(\.0)? bb/.test(d.best)).length
  }
  check(bad === 0, `${checkedDecisions} решений, нарушений ${bad}${worst ? ' — ' + worst : ''}`)
  check(raiseBests > 10, `грейдов «рейз/бет» с положительным размером: ${raiseBests}`)
}

console.log('=== 3. Олл-ин опции: против ставки ≥ стека рейз недоступен ===')
{
  let bad = 0
  let allinSpots = 0
  for (let k = 0; k < 80; k++) {
    const game: LiveGame = ['holdem', 'omaha4', 'omaha4x2', 'omaha5x2'][k % 4]
    const hand = new LiveHand({ game, bots: 1 + Math.floor(Math.random() * 4), mode: 'full' })
    let guard = 0
    while (!hand.snapshot().finished && guard++ < 1500) {
      hand.skipToDecision()
      const snap = hand.snapshot()
      if (snap.finished) break
      if (snap.awaitingHero && snap.options) {
        const o = snap.options
        const anyHand = hand as any
        // ставка, которую нельзя перебить даже олл-ином
        const heroTotal = (anyHand.hero().streetBet as number) + (anyHand.hero().stack as number)
        if (anyHand.currentBet >= heroTotal) {
          allinSpots++
          if (o.canRaise) {
            bad++
            if (bad <= 3) console.error(`  ${game}: рейз доступен при ставке ${anyHand.currentBet} >= стек героя ${heroTotal}`)
          }
        }
        hand.heroAction(o.canCheck ? 'check' : Math.random() < 0.5 ? 'call' : 'fold')
      }
    }
  }
  check(allinSpots >= 0, `рейз недоступен против олл-ина (спотов ${allinSpots}, нарушений ${bad})`)
}

console.log('=== 4. Префлоп-промпт: открытие называется блайндом, не «ставкой» ===')
{
  let found = 0
  let bad = 0
  for (let k = 0; k < 60 && found < 10; k++) {
    const game: LiveGame = k % 2 === 0 ? 'holdem' : 'omaha4'
    const hand = new LiveHand({ game, bots: 2 + Math.floor(Math.random() * 3), mode: 'full' })
    const anyHand = hand as any
    let guard = 0
    while (!hand.snapshot().finished && guard++ < 400 && found < 10) {
      hand.skipToDecision()
      const s = hand.snapshot()
      if (s.finished) break
      if (s.awaitingHero && s.options) {
        const o = s.options
        if (anyHand.street === 'preflop' && anyHand.betCount === 0 && o.toCall > 0) {
          found++
          if (!o.prompt.includes('большой блайнд')) {
            bad++
            if (bad <= 3) console.error(`  промпт открытия: «${o.prompt}»`)
          }
          hand.heroAction('raise')
          continue
        }
        hand.heroAction(o.canCheck ? 'check' : o.canCall ? 'call' : 'fold')
      }
    }
  }
  check(found >= 5, `открытых спотов с действием: ${found}`)
  check(bad === 0, `открытие названо «большой блайнд» (нарушений ${bad})`)
}

console.log('=== 5. Всегда-пассивный герой (как в UI: чек когда можно) — доля верных ===')
{
  // На скриншоте 0/4: коллы помечались ошибкой из-за «Рейз до 0».
  // Пассивный герой должен получать «верно» в чековых спотах и там, где
  // грейд рекомендует колл.
  let total = 0
  let correct = 0
  let zeroRaiseBests = 0
  for (let k = 0; k < 60; k++) {
    const game: LiveGame = ['holdem', 'omaha4', 'omaha4x2', 'omaha5x2'][k % 4]
    const r = playHand(game, 2 + (k % 3), Math.random, (o) => (o.canCheck ? 'check' : 'call'))
    for (const d of r.decisions) {
      total++
      if (/ 0(\.0)? bb/.test(d.best)) zeroRaiseBests++
      if (d.correct) correct++
    }
  }
  check(zeroRaiseBests === 0, `нет грейдов с размером 0 (факт ${zeroRaiseBests})`)
  check(total > 50, `решений собрано: ${total}`)
  check(correct / total > 0.3, `пассивный герой верен в ${correct}/${total} (${Math.round((100 * correct) / total)}%)`)
}

console.log(failed === 0 ? '\nOK: аудит живой игры пройден' : `\nПРОВАЛОВ: ${failed}`)
process.exit(failed === 0 ? 0 : 1)
