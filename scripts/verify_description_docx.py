#!/usr/bin/env python3
"""Финальная проверка docx «Описание возможностей»: заголовки, таблицы, изображения, заглушки."""
import re
from docx import Document

path = "/home/z/my-project/download/Suited_opisanie_vozmozhnostey.docx"
doc = Document(path)

h1 = [p.text for p in doc.paragraphs if p.style.name == "Heading 1"]
h2 = [p.text for p in doc.paragraphs if p.style.name == "Heading 2"]

print("H1 (%d):" % len(h1))
for t in h1:
    print("  -", t)
print("H2: %d" % len(h2))
print("Tables: %d" % len(doc.tables))
for i, tb in enumerate(doc.tables, 1):
    rows, cols = len(tb.rows), len(tb.columns)
    empty_cells = sum(
        1 for r in tb.rows for c in r.cells if not c.text.strip()
    )
    print(f"  table {i}: {rows}x{cols}, empty cells: {empty_cells}")

imgs = doc.inline_shapes
print("Inline images: %d" % len(imgs))

text = "\n".join(p.text for p in doc.paragraphs)
for tb in doc.tables:
    for r in tb.rows:
        text += "\n" + " ".join(c.text for c in r.cells)

bad = ["TODO", "XXX", "【", "____", "undefined", "NaN", "**", "|---|", "待补充"]
found = {b: len(re.findall(re.escape(b), text)) for b in bad if b in text}
print("Leftover placeholders:", found if found else "none")
