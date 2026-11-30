'use client'

// Общие блоки теории: секция и таблица (используются TheoryView и TheoryTopicsExtra)
import { cn } from '@/lib/utils'

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-lg sm:text-xl font-normal text-stone-100">{title}</h2>
      {children}
    </div>
  )
}

export function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-stone-700/70">
      <table className="w-full text-xs sm:text-sm">
        <thead>
          <tr className="bg-stone-900/80">
            {head.map((h, i) => (
              <th key={i} className="px-2.5 py-2 text-left font-normal text-stone-300 whitespace-nowrap">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={i % 2 === 0 ? 'bg-stone-900/40' : 'bg-transparent'}>
              {r.map((c, j) => (
                <td key={j} className={cn('px-2.5 py-1.5 text-stone-300 whitespace-nowrap', j === 0 && 'text-stone-100')}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
