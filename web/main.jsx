import { Brand, ThemeSwitch, NetworkLoading } from './Brand'
import { unlockAudio } from './sound'
import React, { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Upload,
  Database,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowRight,
  Info,
  Check,
  Copy,
  ScanLine,
  Play,
  FileDown,
  FileChartColumn,
  CircleHelp,
  Search,
  History,
  ClipboardPenLine,
  Box,
  CircleAlert,
} from 'lucide-react'
import '@fontsource-variable/geist'
import '@fontsource/ibm-plex-mono/latin-500.css'
import './palette.css'
import './style.css'
import './case.css'
import { CaseBoard, ReportDialog } from './CaseBoard'
import Graph from './Graph'
import { Ledger, Examples, CommunityMap } from './Ledger'
import { FlowInspector, FlowList } from './Flows'
import {
  api,
  groupName,
  moment,
  money,
  number,
  shortDate,
  tier,
  signals,
  Modal,
  saveFile,
} from './common'
import { Directory, Review, Evidence, Import } from './Records'

function hint(s) {
  const secs = s.path.at(-1).time - s.path[0].time
  const time = secs % 60 ? secs + ' sec' : secs / 60 + ' min'
  if (s.name === 'Circular flow') return s.count + ' transfers in ' + time
  if (s.name === 'Rapid movement') return money(s.path[1].amount) + ' sent on in ' + time
  if (s.name === 'Layering') return s.count + ' hops across ' + (s.count + 1) + ' accounts'
  return 'Multiple senders within 30 min'
}

function Inspector({
  related,
  replay,
  a,
  detail,
  open,
  review,
  group,
  select,
  flagged,
  scenario,
  exportCase,
}) {
  const [copied, setCopied] = useState(false)
  const index = flagged.findIndex((row) => row.id === a.id)
  function next(n) {
    select(flagged[index < 0 ? 0 : (index + n + flagged.length) % flagged.length].id)
  }
  async function copyId() {
    try {
      await navigator.clipboard.writeText(a.id)
      setCopied(true)
      setTimeout(() => setCopied(false), 1200)
    } catch {
      open('copy')
    }
  }
  return (
    <aside className="inspector">
      <div className="inspector-head spread">
        <h2>
          <ScanLine />
          Account inspector
        </h2>
        {flagged.length > 1 && (
          <div className="row">
            <button
              className="icon"
              title="Previous flagged account"
              aria-label="Previous flagged account"
              onClick={() => next(-1)}
            >
              <ChevronLeft />
            </button>
            <button
              className="icon"
              title="Next flagged account"
              aria-label="Next flagged account"
              onClick={() => next(1)}
            >
              <ChevronRight />
            </button>
          </div>
        )}
      </div>
      <div className="case-body">
        <div className="identity">
          <div className="row">
            <h2>{a.id}</h2>
            <button
              className="icon"
              onClick={copyId}
              title="Copy account ID"
              aria-label="Copy account ID"
            >
              {copied ? <Check /> : <Copy />}
            </button>
          </div>
          <button className="link" onClick={() => group(a.group)}>
            {groupName(a.group)} <ArrowUpRight />
          </button>
        </div>
        <button className={'score ' + tier(a)} onClick={() => open('score')}>
          <div className="spread">
            <span className="risk-label">
              Account risk <Info />
            </span>
            <span className="badge">
              <i />
              {tier(a)} risk
            </span>
          </div>
          <div className="score-line">
            <strong>
              {a.risk}
              <small>/100</small>
            </strong>
            <div className="track">
              <div style={{ width: a.risk + '%' }} />
            </div>
          </div>
          {scenario && (
            <span className="compare">
              Original score {scenario.base[a.id].risk} → Simulated {a.risk}
            </span>
          )}
        </button>
        <div className="stats">
          <div>
            <span>
              <ArrowDownLeft />
              Inflow
            </span>
            <b>{money(a.volume - detail.sent)}</b>
          </div>
          <div>
            <span>
              <ArrowUpRight />
              Outflow
            </span>
            <b>{money(detail.sent)}</b>
          </div>
        </div>
        <div className="section-heading spread">
          <h3>Risk signals</h3>
          <span className="mono">{String(detail.signals.length).padStart(2, '0')}</span>
        </div>
        <div className="signalList">
          {detail.signals.map((s) => {
            const [Icon, title] = signals[s.name]
            return (
              <button key={s.name} className="signal" onClick={() => open(s)}>
                <Icon />
                <div>
                  <b>{title}</b>
                  <small>{hint(s)}</small>
                </div>
                <ChevronRight />
              </button>
            )
          })}
          {related.length > 0 && (
            <button
              className="signal linked-flow"
              onClick={() =>
                related.length === 1 ? replay(related[0], !!related[0].leadIn) : open('related')
              }
            >
              <Play />
              <div>
                <b>
                  {related.length > 1
                    ? 'View ' + related.length + ' flow cases'
                    : related[0].leadIn
                      ? 'Replay linked sequence'
                      : 'Replay split and merge'}
                </b>
                <small>
                  {related.length > 1
                    ? 'Split and merge'
                    : related[0].leadIn
                      ? related[0].leadIn.length +
                        related[0].path.length +
                        ' transfers · includes split and merge'
                      : related[0].branches.length +
                        ' branches · ' +
                        money(related[0].received) +
                        ' received'}
                </small>
              </div>
              <ChevronRight />
            </button>
          )}
          {!detail.signals.length && !related.length && (
            <p>
              No matching transfer patterns. Open the risk score for model and association points.
            </p>
          )}
        </div>
        <button className="history spread" onClick={() => open('ledger')}>
          <span>
            <History />
            Transfer history
          </span>
          <span>
            {number(a.count)}
            <ChevronRight />
          </span>
        </button>
      </div>
      <div className="case-actions">
        <button className="primary review" onClick={() => open('review')}>
          {review ? <Check /> : <ClipboardPenLine />}
          {review ? 'View review' : 'Review account'}
        </button>
        <button
          className="bordered"
          title="Export case"
          aria-label="Export case"
          onClick={exportCase}
        >
          <FileDown />
        </button>
      </div>
    </aside>
  )
}

function Delay({ tx, current, data, run }) {
  const [minutes, setMinutes] = useState(60)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function simulate(e) {
    e.preventDefault()
    setBusy(true)
    try {
      const result = await api(
        data.key + '/delay?' + new URLSearchParams({ transaction: tx.id, minutes }),
        { method: 'POST' },
      )
      run(result, tx, Number(minutes))
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return (
    <form onSubmit={simulate}>
      <p>Delay one transfer and recompute the graph. The original batch stays unchanged.</p>
      <div className="spread">
        <span className="mono">{tx.id}</span>
        <b>{money(tx.amount)}</b>
      </div>
      <div className="row mono route">
        {tx.src} <ArrowRight />
        {tx.dst}
      </div>
      <label>
        Delay in minutes
        <input
          name="minutes"
          type="number"
          min={1}
          max={1440}
          required
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
        />
      </label>
      <div className="row choices">
        {[5, 15, 30, 60, 120].map((m) => (
          <button type="button" key={m} aria-pressed={+minutes === m} onClick={() => setMinutes(m)}>
            +{m}m
          </button>
        ))}
      </div>
      <p className="spread">
        Recorded <span>{moment(tx.time)} UTC</span>
      </p>
      <p className="spread">
        Simulated{' '}
        <span>
          {Number(minutes) > 0 && Number(minutes) <= 1440
            ? moment(tx.time + Number(minutes) * 60) + ' UTC'
            : '—'}
        </span>
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="spread">
        <span>
          {current.id} · {current.risk}/100
        </span>
        <button className="primary" disabled={busy}>
          {busy ? 'Recomputing…' : 'Run simulation'}
          <ArrowRight />
        </button>
      </div>
    </form>
  )
}

function AccountSearch({ items, select }) {
  const [query, setQuery] = useState('')
  const results = items
    .filter((a) => a.id.toLowerCase().includes(query.toLowerCase().trim()))
    .slice(0, 8)
  return (
    <>
      <label className="search quick">
        <Search />
        <input
          autoFocus
          aria-label="Find account by ID"
          placeholder="Search by account ID"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results.length) select(results[0].id)
          }}
        />
      </label>
      {!results.length && <p>No matching accounts.</p>}
      {results.map((a) => (
        <button key={a.id} className="result spread" onClick={() => select(a.id)}>
          <span className="mono">{a.id}</span>
          <span className={'badge ' + tier(a)}>
            <i />
            {tier(a)} risk · {a.risk}
          </span>
        </button>
      ))}
    </>
  )
}

const tabs = ['Simulator', 'Accounts', 'Communities', 'Reviews']
function App() {
  const [data, setData] = useState(null)
  const [current, setCurrent] = useState(null)
  const [detail, setDetail] = useState(null)
  const [hops, setHops] = useState(2)
  const [tab, setTab] = useState(0)
  const [filter, setFilter] = useState(null)
  const [modal, open] = useState(null)
  const [reviews, setReviews] = useState({})
  const [error, setError] = useState('')
  const [scenario, setScenario] = useState(null)
  const [replayId, setReplayId] = useState(0)
  const [isolated, setIsolated] = useState(null)
  const [full, setFull] = useState(false)
  const [mode, setMode] = useState('space')
  const [showContext, setContext] = useState(true)
  const [showIds, setIds] = useState(true)
  const [board, setBoard] = useState(false)

  function go(tab, filter = null) {
    setTab(tab)
    setFull(false)
    setFilter(filter)
    setIsolated(null)
    open(null)
    window.scrollTo(0, 0)
  }
  function select(id) {
    setCurrent(id)
    go(0)
  }
  function load(result, name, selected, depth = 2) {
    const key = result.key || 'demo'
    if (key !== 'cbi' && !key.startsWith('delay-cbi-') && new URLSearchParams(location.search).has('case'))
      history.replaceState(null, '', '/')
    setBoard(false)
    setReviews(JSON.parse(localStorage.getItem('mg-' + key) || '{}'))
    setError('')
    setData({ ...result, name, key })
    setHops(depth)
    setScenario(null)
    setDetail(null)
    select(selected || result.accounts[0].id)
  }
  function startCase(result) {
    const s = result.caseStudy
    unlockAudio()
    if (location.hash !== '#replay') history.pushState(null, '', '/?case=cbi#replay')
    setBoard(false)
    select(s.hub)
    setMode('space')
    setReplayId((id) => id + 1)
    setIsolated({ ...s, name: 'Synthetic replay', caseReplay: true })
  }
  function demo(initial = false) {
    const params = new URLSearchParams(location.search)
    if (initial && params.get('case') === 'cbi') {
      api('cbi').then((result) => {
        load(result, 'cbi-synthetic.csv', result.caseStudy.hub)
        if (location.hash === '#replay') startCase(result)
        else setBoard(true)
      }).catch((e) => setError(e.message))
      return
    }
    const classic = initial && params.get('demo') === 'classic'
    api(classic ? 'classic' : 'demo')
      .then((d) => {
        const link = initial && d.accounts.find((a) => a.id === params.get('account'))
        load(
          d,
          classic ? 'transactions.csv' : 'network.csv',
          link?.id || (classic ? 'ACC-1042' : 'ACC-4100'),
        )
      })
      .catch((e) => setError(e.message))
  }
  useEffect(() => {
    demo(true)
    const navigate = () => demo(true)
    window.addEventListener('popstate', navigate)
    return () => window.removeEventListener('popstate', navigate)
  }, [])
  useEffect(() => {
    if (!data) return
    let ignore = false
    setError('')
    setDetail(null)
    api(data.key + '/account?id=' + encodeURIComponent(current) + '&hops=' + hops)
      .then((d) => {
        if (!ignore) setDetail(d)
      })
      .catch((e) => {
        if (!ignore) setError(e.message)
      })
    return () => {
      ignore = true
    }
  }, [data, current, hops])
  useEffect(() => {
    function shortcut(e) {
      if (
        e.key === '/' && !board &&
        !document.querySelector('dialog[open]') &&
        !e.target.closest('input,select,textarea')
      ) {
        e.preventDefault()
        open('find')
      }
    }
    document.addEventListener('keydown', shortcut)
    return () => document.removeEventListener('keydown', shortcut)
  }, [board])
  const accounts = useMemo(
    () => Object.fromEntries((data?.accounts || []).map((a) => [a.id, a])),
    [data],
  )
  const flagged = useMemo(() => data?.accounts.filter((a) => a.risk >= 40) || [], [data])
  const groups = useMemo(() => {
    const map = {}
    for (const a of data?.accounts || []) {
      const g = (map[a.group] ??= {
        id: groupName(a.group),
        count: 0,
        flagged: 0,
        risk: a.risk,
        top: a.id,
        group: a.group,
      })
      g.count++
      if (a.risk >= 40) g.flagged++
    }
    return Object.values(map)
  }, [data])
  function reset() {
    load(scenario.original, data.name, current, hops)
    if (scenario.replay?.hub === current) startCase(scenario.original)
    if (scenario.flow?.splitter === current) setIsolated(scenario.flow)
  }
  if (!data) {
    const caseStudy = new URLSearchParams(location.search).get('case') === 'cbi'
    return (
      <>
        <header className="top opening">
          <div className="brand"><Brand /></div>
          <ThemeSwitch />
        </header>
        <main>
          <NetworkLoading
            error={error}
            onRetry={() => { setError(''); demo(true) }}
            title={caseStudy ? 'CBI case study' : 'Transaction network'}
            status={caseStudy ? 'Opening the case file…' : 'Opening the demo ledger…'}
          />
        </main>
      </>
    )
  }
  const a = accounts[current],
    ready = detail?.id === current
  const related = data.flows.filter((f) =>
    f.path.some((t) => t.src === current || t.dst === current),
  )
  const band = ['High', 'Medium', 'Low'].includes(filter) ? filter : null
  const review = Object.hasOwn(reviews, current) ? reviews[current] : null
  const close = () => open(null)
  const report = modal === 'report' &&
    <ReportDialog {...{ data, current, reviews, close }} />
  if (board) return <>
    <CaseBoard data={data} start={() => startCase(data)} report={() => open('report')} />
    {report}
  </>
  function replay(s, joined = false) {
    unlockAudio()
    if (s.branches) {
      go(0)
      setCurrent(s.splitter)
      const flow = data.flows.find((f) => f.branches[0][0] === s.branches[0][0])
      s =
        joined && flow.leadIn
          ? { ...flow, joined: true, path: [...flow.leadIn, ...flow.path] }
          : flow
    } else if (!s.path.some((t) => t.src === current || t.dst === current))
      setCurrent(s.path[0].src)
    setReplayId((id) => id + 1)
    setIsolated(s)
    close()
    window.scrollTo(0, 0)
  }
  function run(result, payment, minutes) {
    load(result, data.name, current, hops)
    const changed = result.accounts.filter((row) => accounts[row.id].risk !== row.risk)
    const change = (row) => Math.abs(row.risk - accounts[row.id].risk)
    changed.sort((a, b) => change(b) - change(a))
    setScenario({
      base: accounts,
      flow: isolated?.branches ? isolated : null,
      replay: isolated?.caseReplay ? isolated : null,
      payment,
      transaction: payment.id,
      minutes,
      original: data,
      anchor: detail,
      changed,
    })
  }
  function save(review) {
    const updated = { ...reviews, [current]: { ...review, updated: new Date().toISOString() } }
    try {
      localStorage.setItem('mg-' + data.key, JSON.stringify(updated))
      setReviews(updated)
    } catch {
      setError('Review could not be saved. Check browser storage.')
    }
    close()
  }
  function exportCase() {
    saveFile(
      current + (scenario ? '-simulation' : '') + '-case.json',
      JSON.stringify(
        {
          dataset: data.name,
          batch: data.key,
          unit: 'INR paise',
          time: 'Unix seconds UTC',
          simulation: scenario
            ? {
                originalBatch: scenario.original.key,
                originalFlow: scenario.flow,
                originalFlowCount: scenario.original.flowTotal,
                simulatedFlowCount: data.flowTotal,
                delayMinutes: scenario.minutes,
                transaction: scenario.transaction,
                originalTransfer: scenario.payment,
                simulatedTime: scenario.payment.time + scenario.minutes * 60,
                originalScore: scenario.base[current].risk,
                scoreChanges: scenario.changed.map((row) => ({
                  id: row.id,
                  before: scenario.base[row.id].risk,
                  after: row.risk,
                })),
              }
            : null,
          account: a,
          review,
          hops,
          detail,
          replay: isolated,
          relatedFlows: related,
          notice:
            'Prioritization only. Temporal paths do not prove identity of funds. Up to 100 recent account events, 500 local replay events and 100 events per example signal.',
        },
        null,
        2,
      ),
    )
  }
  const start = shortDate(data.start),
    end = shortDate(data.end)
  const scope = band
    ? band + ' risk accounts'
    : filter === 'flagged'
      ? 'Flagged accounts'
      : filter
        ? groupName(filter)
        : null
  const items =
    tab === 2
      ? groups
      : tab === 3
        ? data.accounts.filter((a) => Object.hasOwn(reviews, a.id))
        : filter === 'flagged'
          ? flagged
          : band
            ? data.accounts.filter((a) => tier(a) === band)
            : filter
              ? data.accounts.filter((a) => a.group === filter)
              : data.accounts
  return (
    <>
      <nav className="top">
        <button className="brand" onClick={() => go(0)}>
          <Brand />
        </button>
        <div className="tabs">
          {tabs.map((label, i) => (
            <button key={label} aria-current={tab === i ? 'page' : undefined} onClick={() => go(i)}>
              {!i && <Box />}
              {label}
            </button>
          ))}
          <button className="flow-tab" aria-label="Flow cases" onClick={() => open('flows')}>
            Flow cases{data.flowTotal > 0 && <b>{number(data.flowTotal)}</b>}
          </button>
        </div>
        <div className="right">
          <ThemeSwitch />
          <button className="report-button" aria-label="Generate report" title="Generate report"
            onClick={() => open('report')}><FileChartColumn /><span>Report</span></button>
          <button
            className="source"
            title={data.name + ' · ' + start + ' – ' + end + ' UTC'}
            onClick={() => open('upload')}
          >
            <Database />
            {data.key === 'network' ? (
              'Synthetic demo'
            ) : data.key === 'cbi' ? (
              'Synthetic case'
            ) : data.key === 'classic' ? (
              'Original ledger'
            ) : scenario ? (
              'Simulation'
            ) : (
              <span className="batch-name">
                <span className="sr-only">Imported CSV</span>
                {data.name}
              </span>
            )}
            <ChevronDown />
          </button>
          {!data.demo_only && (
            <button className="bordered import" onClick={() => open('upload')}>
              <Upload />
              Import CSV
            </button>
          )}
          <button
            aria-label="Help"
            className="icon help"
            title="Investigation guide"
            onClick={() => open('help')}
          >
            <CircleHelp />
          </button>
        </div>
      </nav>
      <Ledger {...{ data, groups, go, open }} startCase={() => startCase(data)} />
      {report}
      {error && (ready || tab !== 0) && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {(data.dense > 0 || data.limited > 0 || data.flowLimited > 0) && (
        <div className="warn" role="status">
          <CircleAlert />
          {!!data.flowLimited &&
            'Flow search capped for ' +
              number(data.flowLimited) +
              ' transfers. Some branches may be missing. '}
          {!!data.dense &&
            'Collector checks use up to 100 events per window on ' +
              number(data.dense) +
              ' busy accounts. '}
          {!!data.limited &&
            'Search limit reached for ' +
              number(data.limited) +
              ' transfers. Some paths may be missing.'}
        </div>
      )}
      {!tab ? (
        <main className="investigation">
          {ready ? (
            <>
              <Graph
                key={[
                  data.key,
                  a.id,
                  hops,
                  replayId,
                  isolated?.name || 'all',
                  isolated?.path.map((t) => t.id).join(':'),
                ].join(':')}
                {...{
                  detail,
                  accounts,
                  linked: related.find((f) => f.splitter === current && f.leadIn),
                  select,
                  hops,
                  setHops,
                  data,
                  open,
                  isolated,
                  full,
                  setFull,
                  mode,
                  setMode,
                  showContext,
                  setContext,
                  showIds,
                  setIds,
                }}
                modalOpen={!!modal}
                scenario={scenario}
                resetScenario={reset}
                exit={() => setIsolated(null)}
                find={() => open('find')}
                onFlagged={() => go(1, 'flagged')}
                openGroup={(g) => go(1, g)}
              />
              {isolated?.branches ? (
                <FlowInspector
                  flow={isolated}
                  {...{ open, exportCase, select, accounts, replay }}
                />
              ) : (
                <Inspector
                  {...{
                    a,
                    detail,
                    open,
                    review,
                    select,
                    flagged,
                    scenario,
                    exportCase,
                    related,
                    replay,
                  }}
                  group={(g) => go(1, g)}
                />
              )}
            </>
          ) : (
            <NetworkLoading
              error={error}
              title="Transaction network"
              status={`Tracing transfers for ${current}…`}
            />
          )}
        </main>
      ) : (
        <main className="library">
          <div className="spread library-title">
            <div>
              <h1>{scope || ['', 'Accounts', 'Communities', 'Account reviews'][tab]}</h1>
              <div className="dataset">
                <Database />
                {data.name}
                <CalendarDays />
                {start === end ? end : start + ' – ' + end} UTC
              </div>
            </div>
            {scenario && (
              <button className="bordered" onClick={reset}>
                Restore original
              </button>
            )}
          </div>
          {filter && (
            <button
              className="textbtn back"
              onClick={() => go(filter === 'flagged' || band ? 1 : 2)}
            >
              <ChevronLeft /> All {filter === 'flagged' || band ? 'accounts' : 'communities'}
            </button>
          )}
          {tab === 2 && (
            <CommunityMap accounts={data.accounts} groups={groups} inspect={(g) => go(1, g)} />
          )}
          <Directory
            key={tab + '-' + filter}
            title={
              tab === 2
                ? 'Detected communities'
                : tab === 3
                  ? 'Reviewed accounts'
                  : filter === 'flagged'
                    ? 'Review queue'
                    : band
                      ? 'Accounts'
                      : filter
                        ? 'Community members'
                        : 'All accounts'
            }
            items={items}
            communities={tab === 2}
            reviews={reviews}
            select={tab === 2 ? (name) => go(1, groups.find((g) => g.id === name).group) : select}
          />
          <p className="footnote">
            Risk scores prioritize human review. They do not establish wrongdoing.
          </p>
        </main>
      )}
      {modal === 'examples' && (
        <Modal wide title="Test cases" close={close}>
          <Examples accounts={accounts} select={select} audit={data.audit} />
        </Modal>
      )}
      {(modal === 'flows' || modal === 'related') && (
        <Modal wide title="Flow cases" close={close}>
          <FlowList data={data} replay={replay} initial={modal === 'related' ? current : ''} />
        </Modal>
      )}
      {modal === 'flow-evidence' && isolated?.branches && (
        <Modal wide title="Split and merge evidence" close={close}>
          <p>
            Each branch forwards 90–105% of its starting amount. Only the first and last payments on
            each branch count toward the split and merge totals. A prior credit provides context and
            cannot prove the source of funds.
          </p>
          {isolated.joined && (
            <p>
              The earlier events share transfer IDs with the return loop and the split. The split
              duration starts at the first branch payment.
            </p>
          )}
          <Evidence events={isolated.path} select={select} />
          <p>
            Review priority starts at 40. A matching prior credit adds 15, a repeated sender and
            destination adds 10, and a destination with at least 20 credits subtracts 15. Account
            risk scores are independent.
          </p>
        </Modal>
      )}
      {modal === 'impact' && scenario && (
        <Modal wide title="Simulation impact" close={close}>
          <div className="row mono route impact-route">
            <button
              aria-label={'Inspect sender ' + scenario.payment.src}
              onClick={() => select(scenario.payment.src)}
            >
              {scenario.payment.src}
            </button>
            <ArrowRight />
            <button
              aria-label={'Inspect recipient ' + scenario.payment.dst}
              onClick={() => select(scenario.payment.dst)}
            >
              {scenario.payment.dst}
            </button>
            <b>{money(scenario.payment.amount)}</b>
          </div>
          <p>
            {scenario.transaction} moved from {moment(scenario.payment.time)} to{' '}
            {moment(scenario.payment.time + scenario.minutes * 60)} UTC. The simulation uses the
            original communities and fitted anomaly model.
          </p>
          <p>
            Split-and-merge cases across the batch went from {scenario.original.flowTotal} to{' '}
            {data.flowTotal}.
          </p>
          {ready && !detail.timeline.some((t) => t.id === scenario.transaction) && (
            <p className="impact">
              The delayed transfer is outside the current replay. Select its sender or recipient
              above to inspect that account.
            </p>
          )}
          {!!scenario.changed.length && (
            <>
              <div className="scroll">
                <table className="changes">
                  <thead>
                    <tr>
                      <th>Account</th>
                      <th>Original</th>
                      <th>Simulated</th>
                      <th>Change</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scenario.changed.slice(0, 100).map((row) => {
                      const before = scenario.base[row.id],
                        delta = row.risk - before.risk
                      return (
                        <tr key={row.id}>
                          <td>
                            <button className="textbtn" onClick={() => select(row.id)}>
                              {row.id}
                            </button>
                          </td>
                          <td>{before.risk}</td>
                          <td>
                            <b className={tier(row)}>{row.risk}</b>
                          </td>
                          <td>
                            {delta > 0 ? '+' : ''}
                            {delta}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              {scenario.changed.length > 100 && (
                <p>The 100 largest changes are shown. Export the case to get all changes.</p>
              )}
            </>
          )}
          {!scenario.changed.length && <p>This delay leaves all risk scores unchanged.</p>}
        </Modal>
      )}
      {modal === 'find' && (
        <Modal title="Find account" close={close}>
          <AccountSearch items={data.accounts} select={select} />
        </Modal>
      )}
      {modal === 'copy' && (
        <Modal title="Account ID" close={close}>
          <p className="mono">{current}</p>
        </Modal>
      )}
      {modal?.delay && (
        <Modal title="Simulate a transfer delay" close={close}>
          <Delay tx={modal.delay} current={a} data={data} run={run} />
        </Modal>
      )}
      {modal?.transfer && (
        <Modal wide title="Selected transfer" close={close}>
          <Evidence events={[modal.transfer]} select={select} />
        </Modal>
      )}
      {modal === 'paths' && (
        <Modal wide title="Circular paths" close={close}>
          <p>
            Showing {data.paths.length} of {number(data.cycles)} returns in time order. Open a path
            to inspect or replay it. A return can also be a refund.
          </p>
          {data.paths.map((path) => (
            <details key={path.map((t) => t.id).join(':')}>
              <summary>
                {[path[0].src, ...path.map((t) => t.dst)].join(' → ')} · {money(path[0].amount)}
              </summary>
              <Evidence events={path} select={select} />
              <button
                className="bordered replay"
                onClick={() => replay({ name: 'Circular flow', path })}
              >
                <Play /> Replay path
              </button>
            </details>
          ))}
        </Modal>
      )}
      {modal === 'upload' && (
        <Modal title={data.demo_only ? 'Transaction dataset' : 'Import transactions'} close={close}>
          {data.demo_only ? (
            <>
              <p>This public demo uses synthetic transfers.</p>
              <a href="/api/sample.csv" download="network.csv">Download sample CSV</a>
              <div className="spread">
                <button className="textbtn" onClick={() => demo()}>Restore demo</button>
                <a href="/?demo=classic">Open original ledger</a>
              </div>
            </>
          ) : <Import load={load} reset={() => demo()} />}
        </Modal>
      )}
      {modal === 'review' && ready && (
        <Modal wide title={'Review ' + a.id} close={close}>
          {scenario && (
            <p>Notes for this simulation are kept separately from the original review.</p>
          )}
          <Review {...{ detail, save, select, review }} account={a} batch={data.key} />
        </Modal>
      )}
      {modal === 'ledger' && ready && (
        <Modal wide title={'Transfer history · ' + a.id} close={close}>
          <div className="spread">
            <span>
              Latest {detail.events.length} of {number(a.count)} transfers
            </span>
            <a
              href={'/api/' + data.key + '/history?id=' + encodeURIComponent(a.id)}
              download={a.id + '.csv'}
            >
              Download all CSV
            </a>
          </div>
          <Evidence events={detail.events} select={select} />
        </Modal>
      )}
      {modal === 'help' && (
        <Modal title="Simulator guide" close={close}>
          <p>
            Drag to orbit, shift-drag to pan, and scroll or pinch to zoom. The arrow keys, +, − and
            Home work with the graph focused. Press / to find any account.
          </p>
          <p>
            Choose a node to inspect it. Arrows show the total sent in each direction. The glowing
            marker follows the selected payment. Distant clusters show a sample of connections
            within communities. Click a line to cue its next available transfer. Click a distant
            node to open its community. Positions are a layout aid.
          </p>
          <p>
            Play transfers in UTC order, one step per event. The bars show relative amounts. Time
            gaps are compressed. Risk uses the entire batch. Open a risk signal to isolate and
            replay its evidence. The speaker beside the speed control toggles sound. A soft sweep
            follows the payment and a chime marks its arrival.
          </p>
          <p>
            Flow cases lists transfers that split across two to four branches and converge again
            within 30 minutes. Check existing flagged accounts first. Replay additional cases here,
            inspect the exact payments or use Test cases in the built-in ledger for examples.
          </p>
          <p>
            Use What if to delay a transfer in a temporary copy and recalculate scores. Signed
            numbers beside IDs show the change in risk points. Click the simulation summary to
            compare affected accounts. Restore original returns to the unchanged batch.
          </p>
          <p>
            Medium risk starts at 40 and high risk at 70. Scores assist human review and cannot
            establish guilt. Community membership adds no points. Reviews stay in this browser.
          </p>
          <p>
            {data.name} · {start} – {end} UTC
          </p>
        </Modal>
      )}
      {modal === 'score' && ready && (
        <Modal title={'Risk score · ' + a.id} close={close}>
          {scenario && (
            <div className="impact">
              <p>
                Original score {scenario.base[a.id].risk} → Simulated {a.risk}
              </p>
              {scenario.base[a.id].signals
                .filter((s) => !a.signals.includes(s))
                .map((s) => (
                  <p key={s}>{signals[s][1]} no longer detected.</p>
                ))}
              {a.signals
                .filter((s) => !scenario.base[a.id].signals.includes(s))
                .map((s) => (
                  <p key={s}>{signals[s][1]} now detected.</p>
                ))}
            </div>
          )}
          <p>
            Account risk prioritizes review. The score is not a probability of fraud or a measure of
            accuracy. Flow priority is calculated separately.
          </p>
          {detail.signals.map((s) => (
            <p className="spread" key={s.name}>
              {signals[s.name][1]}
              <b>+{s.points}</b>
            </p>
          ))}
          <p className="spread">
            Isolation Forest anomaly<b>+{detail.anomaly}</b>
          </p>
          <p className="spread">
            Incoming network risk<b>+{detail.inherited[0]}</b>
          </p>
          <h3 className="spread">
            Total, capped at 100 <b>{a.risk}</b>
          </h3>
          <p>
            Isolation Forest compares activity, connections, value, balance of flows and duration
            within this batch. It adds up to 10 points for unusual profiles and runs from 32
            accounts.
          </p>
          <p>
            Two rounds of value-weighted propagation add up to 18 points from senders.{' '}
            {detail.inherited[0] > 0 ? 'Largest contributor is ' + detail.inherited[1] + '. ' : ''}
            This measures association across the batch. It does not trace funds.
          </p>
        </Modal>
      )}
      {modal?.path && (
        <Modal wide title={signals[modal.name][1]} close={close}>
          <p>
            {hint(modal)} · +{modal.points} risk points.{' '}
            {modal.name === 'Mule pattern'
              ? 'At least four senders followed by substantial onward payments.'
              : 'Each next transfer retains 85–105% of the previous amount.'}{' '}
            Review the sequence below.
          </p>
          <Evidence events={modal.path} select={select} />
          <button className="primary replay" onClick={() => replay(modal)}>
            <Play />
            Replay path
          </button>
          {!scenario && (
            <button
              className="bordered replay delay-first"
              onClick={() => open({ delay: modal.path[0] })}
            >
              Delay first transfer
            </button>
          )}
        </Modal>
      )}
    </>
  )
}
createRoot(document.getElementById('root')).render(<App />)
