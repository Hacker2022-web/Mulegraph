import { Brand, ThemeSwitch } from './Brand'
import React, { useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  CircleCheck,
  Download,
  FileChartColumn,
  FileText,
  FolderArchive,
  LoaderCircle,
  Play,
  Printer,
} from 'lucide-react'
import { Modal, money, number, saveFile } from './common'

// One dot per synthetic account. The curves connect aggregated layers, not individual paths.
function AccountMap({ study }) {
  const layers = [
    [study.payers, 70, 6, 10, 'Payers', 'var(--steel)'],
    [1, 226, 1, 0, 'Collector', 'var(--high)'],
    [study.relays, 391, 6, 10, 'Relays', 'var(--brass)'],
    [study.downstream, 622, 45, 4.5, 'Downstream', 'var(--steel)'],
  ]
  return (
    <svg
      className="account-map"
      viewBox="0 0 760 329"
      role="img"
      aria-label={
        study.payers +
        ' payers to one collector to ' +
        study.relays +
        ' first-layer relays and ' +
        number(study.downstream) +
        ' downstream accounts'
      }
    >
      {Array.from({ length: 12 }, (_, i) => {
        const shift = i / 11 - 0.5
        return (
          <g fill="none" key={i} strokeWidth="1.2">
            <path
              d={
                'M106 ' + (140 + shift * 110) + ' C153 ' + (140 + shift * 110) + ' 157 140 208 140'
              }
              stroke="var(--steel)"
              opacity=".5"
            />
            <path
              d={'M244 140 C292 140 307 ' + (140 + shift * 170) + ' 355 ' + (140 + shift * 170)}
              stroke="var(--high)"
              opacity=".85"
            />
            <path
              d={
                'M427 ' +
                (140 + shift * 170) +
                ' C467 ' +
                (140 + shift * 170) +
                ' 468 ' +
                (140 + shift * 212) +
                ' 512 ' +
                (140 + shift * 212)
              }
              stroke="var(--brass)"
              opacity=".62"
            />
          </g>
        )
      })}
      {layers.map(([count, x, cols, pitch, label, color]) => (
        <g key={label} fill={color} textAnchor="middle">
          {count === 1 ? (
            <>
              <circle cx={x} cy="140" r="18" fill="none" stroke={color} opacity=".6" />
              <circle cx={x} cy="140" r="10" />
              <text x={x} y="105" fontSize="15">
                {study.hub}
              </text>
            </>
          ) : (
            <path
              d={Array.from({ length: count }, (_, i) => {
                const cx = x + ((i % cols) - (cols - 1) / 2) * pitch
                const cy = 140 + (Math.floor(i / cols) - (Math.ceil(count / cols) - 1) / 2) * pitch
                const r = pitch * 0.29
                return (
                  'M' +
                  (cx - r) +
                  ' ' +
                  cy +
                  'a' +
                  r +
                  ' ' +
                  r +
                  ' 0 1 0 ' +
                  r * 2 +
                  ' 0a' +
                  r +
                  ' ' +
                  r +
                  ' 0 1 0 ' +
                  -r * 2 +
                  ' 0'
                )
              }).join('')}
            />
          )}
          <text x={x} y="289" fontSize="25" fontWeight="600">
            {number(count)}
          </text>
          <text x={x} y="317" fontSize="18" fill="var(--subtle)">
            {label}
          </text>
        </g>
      ))}
    </svg>
  )
}

export function CaseBoard({ data, start, report }) {
  const study = data.caseStudy
  const percent = ((100 * study.debit) / study.credit).toFixed(1)
  return (
    <div className="case-board">
      <nav className="case-nav">
        <a className="brand" href="/">
          <Brand />
        </a>
        <span>Case study 01</span>
        <a className="case-return" href="/">
          <ArrowLeft /> <span>Network demo</span>
        </a>
        <ThemeSwitch />
        <a className="bordered" href="/api/cbi/board.pdf" download>
          <Printer /> Print board
        </a>
      </nav>
      <main>
        <div className="case-lead">
          <div className="case-story">
            <div className="case-kicker">CBI Mumbai &nbsp; / &nbsp; 2 July 2025</div>
            <h1>
              ₹3.81 crore
              <br />
              in one day
            </h1>
            <p>
              The CBI reported that payments from multiple cyber fraud victims reached a single
              suspected mule account. Investigators traced transfers to more than 100 first-layer
              accounts across India and thousands further downstream.
            </p>
            <a href={study.cbi} target="_blank" rel="noreferrer">
              CBI release, 27 July 2025 <ArrowUpRight />
            </a>
          </div>
          <figure>
            <div className="case-kicker">
              <i /> Synthetic network <span>{number(data.accounts.length)} accounts</span>
            </div>
            <AccountMap study={study} />
            <figcaption>
              Each dot represents one fictional account. Lines connect groups. The CBI did not
              publish a transaction ledger in its release.
            </figcaption>
          </figure>
        </div>
        <div className="case-action">
          <section>
            <h2>Which payment triggered the alert?</h2>
            <p>
              Six payers send {money(study.credit)} to {study.hub}. Within {study.minutes} minutes,
              it forwards {money(study.debit)} ({percent}%). Watch {study.trigger} cross the 80%
              threshold.
            </p>
            <div className="case-caption">
              {study.path.length} guided transfers out of {number(data.count)} · All IDs, timings
              and routes are invented.
            </div>
          </section>
          <div className="case-buttons">
            <button className="case-play" onClick={start}>
              <Play fill="currentColor" /> Play 3D replay
            </button>
            <div>
              <button onClick={report}>
                <FileChartColumn /> Report
              </button>
              <a href="/api/cbi.csv" download>
                <Download /> Ledger CSV
              </a>
            </div>
          </div>
        </div>
        <footer>
          <strong>India, 2021–25</strong>
          <p>
            Financial fraud complaints on the national cybercrime portal involved over ₹55,050 crore
            in reported amounts. This figure covers all financial fraud complaints on the portal.
          </p>
          <a href={study.mha} target="_blank" rel="noreferrer">
            Ministry of Home Affairs <ArrowUpRight />
          </a>
        </footer>
      </main>
    </div>
  )
}

export function ReportDialog({ data, current, reviews, close }) {
  const [busy, setBusy] = useState('')
  const [result, setResult] = useState('')
  const [error, setError] = useState('')
  async function download(type) {
    setBusy(type)
    setResult('')
    setError('')
    try {
      const res = await fetch(
        '/api/' + data.key + '/report.' + type + '?id=' + encodeURIComponent(current),
      )
      if (!res.ok) {
        const info = await res.json().catch(() => null)
        throw Error(
          info?.detail || 'Could not generate the report. Retry or download the PDF separately.',
        )
      }
      const url = URL.createObjectURL(await res.blob())
      const link = document.createElement('a')
      link.href = url
      link.download =
        res.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ||
        'Velora-' + current + '.' + type
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 30000)
      setResult(type.toUpperCase() + ' generated. Check your downloads.')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy('')
    }
  }
  return (
    <Modal title="Investigation report" close={close}>
      <div className="report-dialog">
        <strong>{data.name}</strong>
        <p>
          {number(data.accounts.length)} accounts · {number(data.count)} transfers
          <br />
          Focus account <b className="mono">{current}</b>
        </p>
        {data.key.startsWith('delay-') && <p>These results include your hypothetical delay.</p>}
        {[
          [
            'pdf',
            FileText,
            'Download PDF',
            'Risk pie chart, activity and signal charts, ranked accounts, communities and selected transfer evidence.',
          ],
          [
            'zip',
            FolderArchive,
            'Download full report ZIP',
            'The PDF plus every account and transfer, score components and retained evidence paths.',
          ],
        ].map(([type, Icon, label, desc]) => (
          <button key={type} disabled={!!busy} onClick={() => download(type)}>
            <Icon />
            <span>
              <b>{label}</b>
              <small>{desc}</small>
            </span>
            {busy === type ? <LoaderCircle className="report-spin" /> : <Download />}
          </button>
        ))}
        <p>Analyst reviews stay in this browser and are excluded from the report.</p>
        {!!Object.keys(reviews).length && (
          <button
            className="textbtn"
            onClick={() =>
              saveFile(
                'Velora-reviews.json',
                JSON.stringify({ dataset: data.name, reviews }, null, 2),
              )
            }
          >
            <Download /> Save local reviews separately
          </button>
        )}
        {busy && <p role="status">Generating {busy.toUpperCase()}…</p>}
        {result && (
          <p role="status">
            <CircleCheck /> {result}
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
