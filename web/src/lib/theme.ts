import { useEffect, useState } from 'react'

export type ThemePref = 'auto' | 'light' | 'dark'
const KEY = 'bilkent-scheduler:theme'
const media = () => matchMedia('(prefers-color-scheme: dark)')

function read(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'light' || v === 'dark') return v
  } catch { /* storage unavailable */ }
  return 'auto'
}

function apply(pref: ThemePref) {
  const dark = pref === 'dark' || (pref === 'auto' && media().matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
}

export function useTheme() {
  const [pref, setPref] = useState<ThemePref>(read)

  useEffect(() => {
    apply(pref)
    try {
      if (pref === 'auto') localStorage.removeItem(KEY)
      else localStorage.setItem(KEY, pref)
    } catch { /* storage unavailable */ }
    if (pref !== 'auto') return
    // in Auto, follow the device when it switches (e.g. at sunset)
    const m = media()
    const onChange = () => apply('auto')
    m.addEventListener('change', onChange)
    return () => m.removeEventListener('change', onChange)
  }, [pref])

  return [pref, setPref] as const
}
