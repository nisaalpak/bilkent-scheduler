// Literal class strings so Tailwind keeps them.
export const COLORS = [
  { dot: 'bg-sky-500', block: 'bg-sky-100 border-sky-500 text-sky-950 dark:bg-sky-950 dark:text-sky-100' },
  { dot: 'bg-amber-500', block: 'bg-amber-100 border-amber-500 text-amber-950 dark:bg-amber-950 dark:text-amber-100' },
  { dot: 'bg-emerald-500', block: 'bg-emerald-100 border-emerald-500 text-emerald-950 dark:bg-emerald-950 dark:text-emerald-100' },
  { dot: 'bg-rose-500', block: 'bg-rose-100 border-rose-500 text-rose-950 dark:bg-rose-950 dark:text-rose-100' },
  { dot: 'bg-violet-500', block: 'bg-violet-100 border-violet-500 text-violet-950 dark:bg-violet-950 dark:text-violet-100' },
  { dot: 'bg-teal-500', block: 'bg-teal-100 border-teal-500 text-teal-950 dark:bg-teal-950 dark:text-teal-100' },
  { dot: 'bg-orange-500', block: 'bg-orange-100 border-orange-500 text-orange-950 dark:bg-orange-950 dark:text-orange-100' },
  { dot: 'bg-indigo-500', block: 'bg-indigo-100 border-indigo-500 text-indigo-950 dark:bg-indigo-950 dark:text-indigo-100' },
  { dot: 'bg-lime-500', block: 'bg-lime-100 border-lime-600 text-lime-950 dark:bg-lime-950 dark:text-lime-100' },
  { dot: 'bg-fuchsia-500', block: 'bg-fuchsia-100 border-fuchsia-500 text-fuchsia-950 dark:bg-fuchsia-950 dark:text-fuchsia-100' },
]
export const colorAt = (i: number) => COLORS[i % COLORS.length]
