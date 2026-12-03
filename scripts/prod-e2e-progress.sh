#!/usr/bin/env bash
# E2E: карточка «Точность» (периоды) на главной + годовая тепловая карта в календаре.
set -e
AB="agent-browser"
$AB set viewport 520 1000 >/dev/null
$AB open "https://rotbardrotbard.github.io/pokertrainer/" >/dev/null
$AB wait --load networkidle >/dev/null || true

# тестовые данные: дневной журнал за 46 дней + общие итоги (210 ответов)
$AB eval "(()=>{const k=(off)=>{const d=new Date();d.setDate(d.getDate()-off);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};const dl={};const add=(off,a,c)=>{dl[k(off)]={t:{sim:{attempts:a,correct:c}},exams:[]}};add(0,12,9);add(1,25,20);add(3,8,5);add(10,40,33);add(15,6,4);add(20,18,12);add(45,30,25);localStorage.setItem('poker-trainer-stats',JSON.stringify({state:{stats:{sim:{attempts:210,correct:150,hints:0,exams:0,examBest:0,sessionAttempts:0,sessionCorrect:0}},dayLog:dl,kindStats:{},xp:520,answerStreak:0,bestAnswerStreak:0,streak:3,bestStreak:9,lastPlayedDate:k(0)},version:0}));return 'INJECTED'})()"
$AB reload >/dev/null
$AB wait --load networkidle >/dev/null || true
sleep 1.2

echo -n "Период по умолчанию: "
$AB eval "document.querySelector('button[aria-label=\"Переключить период точности\"]').textContent.match(/Точность[^%]*?%/)[0].trim()"
$AB screenshot /tmp/v-home-acc0.png >/dev/null

# 3 клика: неделя → месяц → за все время
for i in 1 2 3; do $AB eval "document.querySelector('button[aria-label=\"Переключить период точности\"]').click()" >/dev/null; sleep 0.35; done
echo -n "После 3 кликов: "
$AB eval "document.querySelector('button[aria-label=\"Переключить период точности\"]').textContent.match(/Точность[^%]*?%/)[0].trim()"
$AB screenshot /tmp/v-home-acc3.png >/dev/null
echo "HOME_OK"

# календарь: Прогресс → Календарь
$AB eval "(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('Прогресс')); b.click(); return 'OK'})()" >/dev/null
sleep 0.8
$AB eval "(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('Календарь')); b.click(); return 'OK'})()" >/dev/null
sleep 1.2
echo -n "Годовая карта: прокрутка вправо = "
$AB eval "(()=>{const el=document.querySelector('.overflow-x-auto'); return el ? Math.round(el.scrollLeft)+'/'+Math.round(el.scrollWidth) : 'NO'})()"
$AB screenshot --full /tmp/v-calendar.png >/dev/null
echo "CAL_SHOT_OK"
$AB close
