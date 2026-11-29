#!/usr/bin/env python3
"""Извлекает реальные номера страниц заголовков H1 из отрендеренного PDF
и печатает JSON для add_toc_placeholders.py --entries.
Использование: python3 toc_pages.py <file.pdf> <количество страниц до тела (обложка+TOC)>
"""
import json
import subprocess
import sys

pdf = sys.argv[1]
front = int(sys.argv[2]) if len(sys.argv) > 2 else 3  # обложка + 1 стр. содержания

HEADINGS = [
    "1. Общие сведения о приложении",
    "2. Установка и запуск",
    "3. Главное меню",
    "4. Симуляторы раздач",
    "5. Тренажёры",
    "6. Калькулятор эквити",
    "7. Теория покера",
    "8. Диапазоны",
    "9. Прогресс и геймификация",
    "10. Помочь проекту",
    "11. Технические особенности",
]

n_pages = 0
info = subprocess.run(["pdfinfo", pdf], capture_output=True, text=True).stdout
for line in info.splitlines():
    if line.startswith("Pages:"):
        n_pages = int(line.split()[-1])

page_texts = {}
for p in range(front + 1, n_pages + 1):
    txt = subprocess.run(
        ["pdftotext", "-f", str(p), "-l", str(p), "-layout", pdf, "-"],
        capture_output=True, text=True,
    ).stdout
    page_texts[p] = " ".join(txt.split())

entries = []
for h in HEADINGS:
    norm = " ".join(h.split())
    found = None
    for p in sorted(page_texts):
        if norm in page_texts[p]:
            found = p - front  # номер страницы тела
            break
    if found is None:
        print(f"NOT FOUND: {h}", file=sys.stderr)
        sys.exit(1)
    entries.append({"level": 1, "text": h, "page": str(found)})

print(json.dumps(entries, ensure_ascii=False))
