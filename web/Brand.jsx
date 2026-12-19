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
