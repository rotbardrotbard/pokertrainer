#!/usr/bin/env bash
# E2E-проверка прода: экзамен в симуляторе Holdem — от старта до разбора.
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

# вернуться на главный экран
$AB eval "(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim().startsWith('Меню')); if(b){b.click();return 'HOME'}return '-'})()" >/dev/null || true
sleep 0.8
click_text "Симуляторы"; sleep 0.8
click_text "Симулятор Holdem"; sleep 0.8

echo -n "Интро: блок экзамена: "
$AB eval "document.body.textContent.includes('Режим экзамена') ? 'EXAM_BLOCK_OK' : 'EXAM_BLOCK_MISSING'"
echo -n "Интро: выбор длины: "
$AB eval "(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='5 вопросов'); return b ? 'LEN_OK' : 'LEN_MISSING' })()"

# выбрать короткий экзамен из 5 вопросов
click_text "5 вопросов"; sleep 0.4
click_text "Начать экзамен"; sleep 1

echo -n "Вопрос 1: "
$AB eval "document.body.textContent.includes('Экзамен') && document.body.textContent.includes('Вопрос 1 из 5') ? 'Q1_OK' : 'Q1_MISSING'"

for i in $(seq 1 6); do
  $AB eval "(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^(Фолд|Колл|Рейз|Бет|Чек)/.test(x.textContent.trim())); if(b){b.click();return 'A'}return '-'})()" >/dev/null
  sleep 0.6
  if [ $i -eq 1 ]; then
    echo -n "Мгновенный вердикт после 1-го ответа: "
    $AB eval "(() => { const t=document.body.textContent; const v=(t.includes('Верно!')||t.includes('Ошибка'))?'OK':'MISSING'; const ca=t.includes('Правильный ответ')?'OK':'MISSING'; const pb=document.querySelectorAll('.bg-gold,.bg-call').length; return 'вердикт: '+v+' · правильный ответ сразу: '+ca+' · сегментов бара (золото/серебро): '+pb })()"
    echo -n "Счётчик бара: "
    $AB eval "(document.body.textContent.match(/Верно: \\d+ · Ошибок: \\d+/)||['нет'])[0]"
  fi
  $AB eval "(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Следующий вопрос'||x.textContent.trim()==='К результатам'); if(b){b.click();return 'N'}return '-'})()" >/dev/null
  sleep 0.5
done

$AB wait --text "Экзамен завершён" >/dev/null 2>&1 || echo "WARN: нет «Экзамен завершён»"
sleep 0.8
echo -n "Результаты: "
$AB eval "(() => { const t=document.body.textContent; const review=(t.match(/Правильный ответ/g)||[]).length; const yours=(t.match(/Ваш ответ/g)||[]).length; return 'счёт: ' + (t.includes('верных решений')?'OK':'MISSING') + ' · разбор: ' + review + ' строк с правильным ответом · ' + yours + ' строк «Ваш ответ»' })()"
$AB screenshot --full "/tmp/prod-exam-holdem.png" >/dev/null
echo "SHOT_OK"
$AB close
