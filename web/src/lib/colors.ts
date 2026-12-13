// Literal class strings so Tailwind keeps them.
export const COLORS = [
  { dot: 'bg-sky-500', block: 'bg-sky-200 border-sky-600 text-sky-950 dark:bg-sky-900 dark:border-sky-400 dark:text-sky-50' },
  { dot: 'bg-amber-500', block: 'bg-amber-200 border-amber-600 text-amber-950 dark:bg-amber-900 dark:border-amber-400 dark:text-amber-50' },
  { dot: 'bg-emerald-500', block: 'bg-emerald-200 border-emerald-600 text-emerald-950 dark:bg-emerald-900 dark:border-emerald-400 dark:text-emerald-50' },
  { dot: 'bg-rose-500', block: 'bg-rose-200 border-rose-600 text-rose-950 dark:bg-rose-900 dark:border-rose-400 dark:text-rose-50' },
  { dot: 'bg-violet-500', block: 'bg-violet-200 border-violet-600 text-violet-950 dark:bg-violet-900 dark:border-violet-400 dark:text-violet-50' },
  { dot: 'bg-teal-500', block: 'bg-teal-200 border-teal-600 text-teal-950 dark:bg-teal-900 dark:border-teal-400 dark:text-teal-50' },
  { dot: 'bg-orange-500', block: 'bg-orange-200 border-orange-600 text-orange-950 dark:bg-orange-900 dark:border-orange-400 dark:text-orange-50' },
  { dot: 'bg-indigo-500', block: 'bg-indigo-200 border-indigo-600 text-indigo-950 dark:bg-indigo-900 dark:border-indigo-400 dark:text-indigo-50' },
  { dot: 'bg-lime-500', block: 'bg-lime-200 border-lime-700 text-lime-950 dark:bg-lime-900 dark:border-lime-400 dark:text-lime-50' },
  { dot: 'bg-fuchsia-500', block: 'bg-fuchsia-200 border-fuchsia-600 text-fuchsia-950 dark:bg-fuchsia-900 dark:border-fuchsia-400 dark:text-fuchsia-50' },
]
export const colorAt = (i: number) => COLORS[i % COLORS.length]
