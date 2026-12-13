import { useTheme, type ThemePref } from '../lib/theme'

const OPTIONS: { value: ThemePref; label: string; title: string }[] = [
  { value: 'auto', label: 'Auto', title: 'Follow the device theme' },
  { value: 'light', label: 'Light', title: 'Always light' },
  { value: 'dark', label: 'Dark', title: 'Always dark' },
]

export function ThemeSwitch() {
  const [pref, setPref] = useTheme()
  return (
    <div role="radiogroup" aria-label="Theme" className="flex rounded-lg border border-stone-300 bg-white p-0.5 text-xs dark:border-stone-700 dark:bg-stone-900">
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={pref === o.value}
          title={o.title}
          onClick={() => setPref(o.value)}
          className={`rounded-md px-2.5 py-1 ${
            pref === o.value
              ? 'bg-stone-800 text-white dark:bg-stone-200 dark:text-stone-900'
              : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
