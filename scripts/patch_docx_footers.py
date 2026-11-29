#!/usr/bin/env python3
"""Патч docx после генерации: явные форматы номеров страниц в футерах (WPS-совместимость)
и удаление пустых <w:pgNumType/> из document.xml."""
import os
import re
import sys
import zipfile

path = sys.argv[1]
tmp = path + ".tmp"

with zipfile.ZipFile(path) as zin, zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as zout:
    for item in zin.infolist():
        data = zin.read(item.filename)
        name = item.filename
        if name == "word/document.xml":
            xml = data.decode("utf-8")
            xml = xml.replace("<w:pgNumType/>", "")
            data = xml.encode("utf-8")
        elif re.match(r"word/footer\d+\.xml$", name):
            xml = data.decode("utf-8")
            fmt = None
            if "888888" in xml:      # футер секции «Содержание» — римские
                fmt = "ROMAN"
            elif "444444" in xml:    # футер тела — арабские
                fmt = "arabic"
            if fmt:
                n1 = len(re.findall(r"(<w:instrText[^>]*>)\s*PAGE\s*(</w:instrText>)", xml))
                xml = re.sub(
                    r"(<w:instrText[^>]*>)\s*PAGE\s*(</w:instrText>)",
                    r"\1 PAGE \\* " + fmt + r" \\* MERGEFORMAT \2",
                    xml,
                )
                n2 = len(re.findall(r'w:instr="\s*PAGE\s*"', xml))
                xml = re.sub(
                    r'w:instr="\s*PAGE\s*"',
                    'w:instr="PAGE \\\\* ' + fmt + ' \\\\* MERGEFORMAT"',
                    xml,
                )
                print(f"{name}: fmt={fmt}, instrText patched={n1}, fldSimple patched={n2}")
        zout.writestr(item, data)

os.replace(tmp, path)
print("patched:", path)
