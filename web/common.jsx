import React, { useEffect, useRef } from 'react'
import { X, Repeat2, Zap, Layers3, GitMerge } from 'lucide-react'

export const number = (n) => n.toLocaleString('en-IN')
export const money = (n) => '₹' + number(n / 100)
export const tier = (a) => (a.risk >= 70 ? 'High' : a.risk >= 40 ? 'Medium' : 'Low')
export const groupName = (n) => 'Community ' + String(n).padStart(2, '0')
export const signals = {
  'Circular flow': [Repeat2, 'Circular transactions'],
  'Rapid movement': [Zap, 'Rapid fund movement'],
  Layering: [Layers3, 'Multi-hop layering'],
  'Split and merge': [GitMerge, 'Split and merge'],
  'Mule pattern': [GitMerge, 'Possible mule activity'],
}
export const shortDate = (t) =>
  new Date(t * 1000).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
export const moment = (t) => new Date(t * 1000).toISOString().replace('T', ' ').slice(0, 19)
export async function api(path, options) {
  const res = await fetch('/api/' + path, options)
  const json = await res.json()
  if (!res.ok) throw Error(json.detail || 'Request failed')
  return json
}
export function saveFile(name, value) {
  const url = URL.createObjectURL(new Blob([value], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 500)
}
export function Modal({ title, close, children, wide }) {
  const ref = useRef()
  useEffect(() => {
    ref.current.showModal()
  }, [])
  return (
    <dialog
      className={wide ? 'wide' : ''}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <header>
          <h2>{title}</h2>
          <button className="icon" onClick={close} aria-label="Close">
            <X />
          </button>
        </header>
        <section>{children}</section>
      </div>
    </dialog>
  )
}
