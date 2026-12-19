import React, { useState } from 'react'
import { Sun, Moon } from 'lucide-react'

export function Brand() {
  return (
    <>
      <span className="velora-mark"><img src="/velora.png" alt="" /></span>
      Velora
    </>
  )
}

export function ThemeSwitch() {
  const root = document.documentElement
  const [theme, setTheme] = useState(root.dataset.theme)
  const next = theme === 'light' ? 'dark' : 'light'
  const label = 'Switch to ' + next + ' mode'
  function toggle() {
    root.dataset.theme = next
    setTheme(next)
    try {
      localStorage.setItem('velora-theme', next)
    } catch {
      // The current page still works when storage is disabled.
    }
  }
  return (
    <button className="icon theme-switch" title={label} aria-label={label} onClick={toggle}>
      {next === 'light' ? <Sun /> : <Moon />}
    </button>
  )
}

export function NetworkLoading({ title, status, error, onRetry }) {
  const upper = 'M12 44 H47 C78 44 72 12 104 12 H140 C172 12 166 44 197 44 H232'
  const lower = 'M12 44 H47 C78 44 72 76 104 76 H140 C172 76 166 44 197 44 H232'
  return (
    <section className="loading" role={error ? 'alert' : 'status'}>
      {!error && (
        <svg viewBox="0 0 244 88" aria-hidden="true">
          <path d={upper} fill="none" />
          <path d={lower} fill="none" />
          <path className="route" pathLength="100" d={upper} />
          <path className="route alt" pathLength="100" d={lower} />
          <circle cx="12" cy="44" r="6" />
          <circle cx="122" cy="12" r="6" />
          <circle cx="122" cy="76" r="6" />
          <circle cx="232" cy="44" r="6" />
          <g fill="var(--signal)" stroke="none">
            <circle cx="47" cy="44" r="4" />
            <circle cx="197" cy="44" r="4" />
          </g>
        </svg>
      )}
      <h1>{error ? 'Couldn’t open the network' : title}</h1>
      <p>{error || status}</p>
      {error && onRetry && <button className="bordered" onClick={onRetry}>Try again</button>}
    </section>
  )
}
