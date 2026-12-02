# -*- coding: utf-8 -*-
# Палитра «чёрное золото»: системная замена emerald → gold, синего (call/sky) → серебро.
# Замены применяются по порядку: сначала длинные составные паттерны, затем отдельные токены.
import re
from pathlib import Path

ROOT = Path('/home/z/my-project/src/components/poker')

# (старое, новое) — порядок критичен
REPL: list[tuple[str, str]] = [
    # --- составные паттерны кнопок ---
    ('bg-emerald-600 text-white hover:bg-emerald-500', 'bg-gold text-stone-950 hover:bg-gold/90'),
    ('border-emerald-600 bg-emerald-800/50 text-emerald-100 hover:bg-emerald-700 hover:text-white',
     'border-call bg-call/90 text-stone-950 hover:bg-call'),
    # серебряный колл-вариант в выборе действия (LiveGame и др.)
    ('bg-sky-700/90 text-stone-50', 'bg-call/90 text-stone-950'),
    ('bg-sky-600/80 text-white', 'bg-call text-stone-950'),
    # звонкие тексты синего → нейтральные
    ('text-sky-300', 'text-stone-300'),
    ('text-sky-400', 'text-stone-300'),
    ('border-sky-800', 'border-stone-600'),
    # колл-ячейки и чипы: серебро с тёмным текстом
    ('bg-call/90 text-stone-50', 'bg-call/90 text-stone-950'),
    ('bg-call/15 text-sky-300 border border-call/30', 'bg-call/15 text-stone-200 border border-call/40'),
    # --- emerald с прозрачностью (длинные first) ---
    ('emerald-950/60', 'gold/15'), ('emerald-950/50', 'gold/10'), ('emerald-950/30', 'gold/10'),
    ('emerald-950/25', 'gold/10'), ('emerald-950/20', 'gold/10'),
    ('emerald-900/70', 'gold/25'), ('emerald-900/60', 'gold/25'), ('emerald-900/50', 'gold/20'),
    ('emerald-900/40', 'gold/15'),
    ('emerald-800/50', 'gold/20'), ('emerald-800', 'gold/30'),
    ('emerald-700/40', 'gold/25'), ('emerald-700', 'gold/60'),
    ('emerald-600/90', 'gold/90'), ('emerald-600/60', 'gold/60'), ('emerald-600/50', 'gold/50'),
    ('emerald-600/40', 'gold/40'), ('emerald-600', 'gold'),
    ('emerald-500/90', 'gold'), ('emerald-500/80', 'gold/80'), ('emerald-500/60', 'gold/60'),
    ('emerald-500/50', 'gold/50'), ('emerald-500/40', 'gold/50'), ('emerald-500/30', 'gold/40'),
    ('emerald-500/15', 'gold/15'), ('emerald-500/10', 'gold/10'), ('emerald-500', 'gold'),
    ('emerald-400/90', 'gold/90'), ('emerald-400/80', 'gold/80'), ('emerald-400/60', 'gold/60'),
    ('emerald-400', 'gold'),
    ('emerald-300/90', 'gold/80'), ('emerald-300', 'gold/80'),
    ('emerald-200', 'gold/70'), ('emerald-100', 'gold'),
]

def main():
    changed = 0
    for f in sorted(ROOT.glob('*.tsx')):
        s = f.read_text(encoding='utf-8')
        orig = s
        for old, new in REPL:
            s = s.replace(old, new)
        if s != orig:
            f.write_text(s, encoding='utf-8')
            changed += 1
            print(f'  {f.name}')
    print(f'Файлов изменено: {changed}')
    # контроль: не осталось ли emerald/sky
    left = []
    for f in ROOT.glob('*.tsx'):
        for i, line in enumerate(f.read_text(encoding='utf-8').splitlines(), 1):
            if 'emerald' in line or re.search(r'\bsky-\d', line):
                left.append(f'{f.name}:{i}: {line.strip()[:100]}')
    if left:
        print('ОСТАЛИСЬ Упоминания:')
        for l in left[:30]:
            print(' ', l)
    else:
        print('Контроль: emerald/sky в компонентах не осталось')

if __name__ == '__main__':
    main()
