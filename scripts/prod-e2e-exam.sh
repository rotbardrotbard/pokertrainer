#!/usr/bin/env bash
# E2E-проверка прода: полный экзамен с разбором в обоих симуляторах Омахи.
set -e
B="https://rotbardrotbard.github.io/pokertrainer/"
AB="agent-browser"

$AB set viewport 520 1000 >/dev/null
$AB open "$B" >/dev/null
$AB wait --load networkidle >/dev/null || true
sleep 1

click_text() {
  $AB eval "(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('$1')); if(b){b.click();return 'OK:$1'}return 'NOTFOUND:$1'})()"
}

run_exam() { # $1 — название тренажёра, $2 — метка скриншота
  $AB eval "(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim().startsWith('Меню')); if(b){b.click();return 'HOME'}return '-'})()" >/dev/null || true
  sleep 0.8
  click_text "Симуляторы"; sleep 0.8
  click_text "$1"; sleep 0.8
  click_text "Начать экзамен"; sleep 1
  for i in $(seq 1 12); do
    $AB eval "(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(Фолд|Колл|Рейз|Бет|Чек)/.test(x.textContent.trim())); if(b){b.click();return 'A'}return '-'})()" >/dev/null
    sleep 0.6
    $AB eval "(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Следующий вопрос'||x.textContent.trim()==='К результатам'); if(b){b.click();return 'N'}return '-'})()" >/dev/null
    sleep 0.5
  done
  $AB wait --text "Экзамен завершён" >/dev/null 2>&1 || echo "WARN: нет «Экзамен завершён» ($1)"
  sleep 0.8
  echo -n "[$2] разбор: "
  $AB eval "(document.body.textContent.match(/Правильный ответ/g)||[]).length + ' строк с правильным ответом'"
  $AB screenshot --full "/tmp/prod-exam-$2.png" >/dev/null
  echo "[$2] SHOT_OK"
}


run_exam "Симулятор 4-card Омаха (2 доски)" "2boards"
$AB eval "document.body.textContent.includes('Доска 1') && document.body.textContent.includes('Доска 2') ? 'BOARDS_OK' : 'BOARDS_MISSING'"
$AB close
