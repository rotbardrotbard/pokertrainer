#!/usr/bin/env python3
"""Патч TOC после add_toc_placeholders.py:
1) первой записи (внутри абзаца поля TOC) добавляет кэшированный результат PAGEREF,
   чтобы номер страницы был виден без обновления поля;
2) удаляет дублирующий обычный абзац с той же первой записью."""
import os
import re
import sys
import zipfile

path = sys.argv[1]
first_text = sys.argv[2]   # текст первой записи
first_page = sys.argv[3]   # её номер страницы

with zipfile.ZipFile(path) as zin:
    items = {i.filename: zin.read(i.filename) for i in zin.infolist()}
    order = [i.filename for i in zin.infolist()]

xml = items["word/document.xml"].decode("utf-8")

# 1) Кэшированный результат PAGEREF первой записи
m = re.search(r'PAGEREF _Toc\d+ \\h</w:instrText>', xml)
if not m:
    print("PAGEREF instrText not found"); sys.exit(1)
pos = m.end()
sep = xml.find('<w:fldChar w:fldCharType="separate"/>', pos)
if sep == -1:
    print("PAGEREF separate not found"); sys.exit(1)
ins = sep + len('<w:fldChar w:fldCharType="separate"/>')
xml = xml[:ins] + f'<w:t xml:space="preserve">{first_page}</w:t>' + xml[ins:]
print("PAGEREF cached result inserted:", first_page)

# 2) Удаление дублирующего абзаца первой записи
para_re = re.compile(r'<w:p>(?:(?!</w:p>).)*?</w:p>', re.S)
start = xml.find('fldCharType="begin"')
# идём по абзацам после абзаца поля TOC
field_para_end = xml.find('</w:p>', start) + len('</w:p>')
dup_removed = False
for m2 in para_re.finditer(xml, field_para_end):
    block = m2.group(0)
    if first_text in block and "fldChar" not in block and "hyperlink" not in block:
        xml = xml[:m2.start()] + xml[m2.end():]
        dup_removed = True
        print("duplicate first TOC entry removed")
        break
if not dup_removed:
    print("WARNING: duplicate first TOC entry not found")

items["word/document.xml"] = xml.encode("utf-8")

tmp = path + ".tmp"
with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as zout:
    for name in order:
        zout.writestr(name, items[name])
os.replace(tmp, path)
print("patched:", path)
