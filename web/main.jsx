import React, { useState, useEffect, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Network,
  Users,
  Boxes,
  ClipboardCheck,
  CircleHelp,
  Upload,
  Download,
  CalendarDays,
  Database,
  ArrowLeftRight,
  ShieldAlert,
  Repeat2,
  ChevronRight,
  UserRound,
  Search,
  ChevronLeft,
  ArrowDown,
  Info,
  FileSpreadsheet,
  ArrowRight,
  Check,
  ChevronDown,
  ListFilter,
  ArrowUp,
  FolderOpen,
} from 'lucide-react'
import '@fontsource-variable/inter'
import './style.css'
import Graph from './Graph'
import {
  api,
  tier,
  moment,
  number,
  money,
  shortDate,
  groupName,
  signals,
  Modal,
  saveFile,
} from './common'

function Metrics({ data, open }) {
  const { accounts, series } = data
  const cards = [
    [Users, 'Total accounts', accounts.length, 'purple', '#6557ef'],
    [ArrowLeftRight, 'Transactions', data.count, 'blue', '#347fec'],
    [
      ShieldAlert,
      'Flagged accounts',
      accounts.filter((a) => a.risk >= 40).length,
      'red',
      '#f04c61',
    ],
    [Repeat2, 'Circular paths', data.cycles, 'orange', '#f49920'],
  ]
  return (
    <div className="metrics">
      {cards.map(([Icon, title, value, tone, color], i) => {
        const samples = series.slice(-30).map((day) => day[i])
        const min = Math.min(...samples),
          delta = Math.max(...samples) - min || 1
        const path = samples.map((v, j) => [
          (j / Math.max(1, samples.length - 1)) * 110,
          33 - (28 * (v - min)) / delta,
        ])
        const d = path.slice(1).reduce((line, [x, y], j) => {
          const [px, py] = path[j]
          return line + ` C${(x + px) / 2},${py} ${(x + px) / 2},${y} ${x},${y}`
        }, 'M' + path[0])
        return (
          <div className="card metric" key={title}>
            <div className={'tile ' + tone}>
              <Icon />
            </div>
            <div>
              {i === 3 && value > 0 ? (
                <button className="pathLink" onClick={() => open('paths')}>
                  <span>{title}</span>
                  <ChevronRight />
                </button>
              ) : (
                <span>{title}</span>
              )}
              <strong>{number(value)}</strong>
            </div>
            {path.length > 1 && (
              <svg viewBox="0 0 112 42" className="spark">
                <title>
                  Daily {title.toLowerCase()} · last {path.length} active UTC
                  days · {samples.join(', ')}
                </title>
                <defs>
                  <linearGradient id={tone} x1="0" y1="0" x2="0" y2="1">
                    <stop stopColor={color} stopOpacity=".21" />
                    <stop offset="1" stopColor={color} stopOpacity=".01" />
                  </linearGradient>
                </defs>
                <path d={d + ' L110 42L0 42Z'} fill={`url(#${tone})`} />
                <path d={d} stroke={color} strokeWidth="2" fill="none" />
              </svg>
            )}
          </div>
        )
      })}
    </div>
  )
}

function hint(s) {
  const secs = s.path.at(-1).time - s.path[0].time
  const time = secs % 60 ? secs + ' sec' : secs / 60 + ' min'
  if (s.name === 'Circular flow') return s.count + ' transfers in ' + time
  if (s.name === 'Rapid movement')
    return money(s.path[1].amount) + ' sent on in ' + time
  if (s.name === 'Layering')
    return s.count + ' hops across ' + (s.count + 1) + ' accounts'
  return 'Multiple senders within 30 min'
}

function Risk({ a }) {
  return (
    <span className={'badge ' + tier(a)}>
      <i />
      {tier(a)} risk
    </span>
  )
}
function Inspector({ a, detail, open, review, group }) {
  return (
    <aside className="card inspector">
      <div className="identity">
        <div className={'tile ' + tier(a)}>
          <UserRound />
        </div>
        <div>
          <h2>{a.id}</h2>
          <button className="link" onClick={() => group(a.group)}>
            {groupName(a.group)} <ChevronRight />
          </button>
        </div>
        <Risk a={a} />
      </div>
      <button className="score" onClick={() => open('score')}>
        <div>
          <span>
            Risk score <Info size={14} />
          </span>
          <b className={tier(a)}>
            {a.risk}
            <small> / 100</small>
          </b>
        </div>
        <div className="track">
          <div className={tier(a)} style={{ width: a.risk + '%' }} />
        </div>
      </button>
      <div className="stats">
        <div>
          <span>Inflow</span>
          <b>{money(a.volume - detail.sent)}</b>
        </div>
        <div>
          <span>Outflow</span>
          <b>{money(detail.sent)}</b>
        </div>
        <div>
          <span>Transfers</span>
          <b>{a.count}</b>
        </div>
      </div>
      <h3>
        Risk signals <small>{detail.signals.length}</small>
      </h3>
      <div className="signalList">
        {detail.signals.map((s) => {
          const [Icon, title, color] = signals[s.name]
          return (
            <button key={s.name} className="signal" onClick={() => open(s)}>
              <div className={'tile ' + color}>
                <Icon />
              </div>
              <div>
                <b>{title}</b>
                <span>{hint(s)}</span>
              </div>
              <ChevronRight />
            </button>
          )
        })}
        {!detail.signals.length && (
          <p>
            No direct pattern matched. Select the score to inspect anomaly and
            network contributions.
          </p>
        )}
      </div>
      <button className="primary review" onClick={() => open('review')}>
        {review ? <Check /> : <FolderOpen />}
        {review ? 'View review' : 'Review account'}
        <ArrowRight />
      </button>
    </aside>
  )
}

function Directory({ items, select, title, reviews, communities = false }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(0)
  const [sort, setSort] = useState(['risk', -1])
  const filtered = items.filter(
    (a) =>
      a.id.toLowerCase().includes(query.toLowerCase()) &&
      (!filter || filter === tier(a)),
  )
  const [key, dir] = sort
  filtered.sort(
    (a, b) => dir * (key === 'id' ? a.id.localeCompare(b.id) : a[key] - b[key]),
  )
  const part = filtered.slice(page * 10, page * 10 + 10)
  const fields = communities
    ? [
        ['id', 'Community'],
        ['count', 'Accounts'],
        ['flagged', 'Flagged'],
        ['risk', 'Peak risk'],
        ['top', 'Top account'],
      ]
    : [
        ['id', 'Account ID'],
        ['risk', 'Risk score'],
        ['signals', 'Risk signals'],
        ['group', 'Community'],
        ['count', 'Transfers'],
        ['volume', 'Total volume'],
        ['review', 'Review'],
      ]
  return (
    <div className="card directory">
      <header>
        <h2>
          {title} <small>{number(filtered.length)}</small>
        </h2>
        <div className="row">
          <label className="search">
            <Search />
            <input
              aria-label={'Search ' + title}
              placeholder={
                communities ? 'Search communities' : 'Search accounts'
              }
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(0)
              }}
            />
          </label>
          <div className="dropdown">
            <ListFilter />
            <select
              aria-label="Filter by risk"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value)
                setPage(0)
              }}
            >
              <option value="">All risk levels</option>
              {['High', 'Medium', 'Low'].map((t) => (
                <option key={t} value={t}>
                  {t} risk
                </option>
              ))}
            </select>
            <ChevronDown />
          </div>
        </div>
      </header>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {fields.map(([k, label]) => (
                <th key={k}>
                  {['signals', 'review', 'top'].includes(k) ? (
                    label
                  ) : (
                    <button
                      onClick={() => {
                        setPage(0)
                        setSort([k, k === key ? -dir : -1])
                      }}
                    >
                      {label}
                      {key === k && (dir < 0 ? <ArrowDown /> : <ArrowUp />)}
                    </button>
                  )}
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {part.map((a) => (
              <tr key={a.id} onClick={() => select(a.id)}>
                <td>
                  <button className="textbtn">{a.id}</button>
                </td>
                {communities ? (
                  <>
                    <td>{a.count}</td>
                    <td>{a.flagged}</td>
                    <td>
                      <b className={tier(a)}>{a.risk}</b>
                    </td>
                    <td>{a.top}</td>
                  </>
                ) : (
                  <>
                    <td>
                      <b className={tier(a)}>{a.risk}</b> <Risk a={a} />
                    </td>
                    <td>{a.signals.length ? a.signals.join(' · ') : '—'}</td>
                    <td>{groupName(a.group)}</td>
                    <td>{number(a.count)}</td>
                    <td>{money(a.volume)}</td>
                    <td>
                      {(Object.hasOwn(reviews, a.id) &&
                        reviews[a.id]?.status) ||
                        'Unreviewed'}
                    </td>
                  </>
                )}
                <td>
                  <ChevronRight size={16} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!part.length && (
        <p className="empty">
          No matching {communities ? 'communities' : 'accounts'}.
        </p>
      )}
      <footer>
        <span>
          {part.length ? page * 10 + 1 : 0}–{page * 10 + part.length} of{' '}
          {number(filtered.length)}
        </span>
        <div className="row">
          <button
            className="bordered icon"
            aria-label="Previous page"
            disabled={!page}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft />
          </button>
          <button
            className="bordered icon"
            aria-label="Next page"
            disabled={(page + 1) * 10 >= filtered.length}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      </footer>
    </div>
  )
}

function Evidence({ events, select }) {
  return (
    <div className="scroll">
      <table className="events">
        <thead>
          <tr>
            <th>Transfer · UTC</th>
            <th>From</th>
            <th>To</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          {events.map((t) => (
            <tr key={t.id}>
              <td>
                {t.id}
                <span>{moment(t.time)}</span>
              </td>
              {[t.src, t.dst].map((n) => (
                <td key={n}>
                  <button className="textbtn" onClick={() => select(n)}>
                    {n}
                  </button>
                </td>
              ))}
              <td>{money(t.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
function Review({ save, review, detail, select, batch, account }) {
  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          save(Object.fromEntries(new FormData(e.target)))
        }}
      >
        <label>
          Disposition
          <select
            name="status"
            defaultValue={review?.status || 'Investigating'}
          >
            {['Investigating', 'Escalated', 'Cleared'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Analyst notes
          <textarea
            maxLength={3000}
            name="notes"
            placeholder="Record evidence or a plausible explanation…"
            defaultValue={review?.notes}
          />
        </label>
        <div className="spread">
          <span>Saved in this browser only</span>
          <button className="primary">
            <Check />
            Save review
          </button>
        </div>
      </form>
      <div className="spread">
        <h3>
          Latest transfers ({detail.events.length} of {account.count})
        </h3>
        <a
          href={
            '/api/' + batch + '/history?id=' + encodeURIComponent(account.id)
          }
          download={account.id + '.csv'}
        >
          Download all CSV
        </a>
      </div>
      <Evidence events={detail.events} select={select} />
    </>
  )
}

function Import({ load, reset }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e) {
    e.preventDefault()
    const file = e.target.elements.csv.files[0]
    setBusy(true)
    try {
      load(await api('analyze', { method: 'POST', body: file }), file.name)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit}>
      <p>
        Use synthetic or de-identified INR transfers. The local server keeps one
        imported batch in memory. Importing another replaces it.
      </p>
      <a href="/api/sample.csv" download="transactions.csv">
        <FileSpreadsheet size={17} /> Download sample CSV
      </a>
      <pre>
        transaction_id,source,target,amount,timestamp
        <br />
        TX-1,A,B,9800,2026-11-01T10:00:00Z
      </pre>
      <label>
        CSV file · 100,000 rows or 20 MB maximum
        <input required type="file" name="csv" accept=".csv,text/csv" />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="spread">
        <button
          type="button"
          className="textbtn"
          disabled={busy}
          onClick={reset}
        >
          Restore demo
        </button>
        <button disabled={busy} className="primary">
          {busy ? 'Analyzing…' : 'Analyze CSV'}
        </button>
      </div>
    </form>
  )
}
const tabs = [
  ['Investigation', Network],
  ['Accounts', Users],
  ['Communities', Boxes],
  ['Reviews', ClipboardCheck],
]
function App() {
  const [data, setData] = useState(null),
    [current, setCurrent] = useState(null)
  const [detail, setDetail] = useState(null),
    [hops, setHops] = useState(2)
  const [tab, setTab] = useState(0),
    [community, setCommunity] = useState(0)
  const [modal, open] = useState(null),
    [reviews, setReviews] = useState({})
  const [error, setError] = useState('')
  function go(n, c = 0) {
    setTab(n)
    setCommunity(c)
    open(null)
    window.scrollTo(0, 0)
  }
  function select(id) {
    setCurrent(id)
    go(0)
  }
  function load(result, name) {
    const key = result.key || 'demo'
    setReviews(JSON.parse(localStorage.getItem('mg-' + key) || '{}'))
    setError('')
    setData({ ...result, name, key })
    setHops(2)
    select(key === 'demo' ? 'ACC-1042' : result.accounts[0].id)
  }
  function demo() {
    api('demo')
      .then((d) => load(d, 'transactions.csv'))
      .catch((e) => setError(e.message))
  }
  useEffect(demo, [])
  useEffect(() => {
    if (!data) return
    let ignore = false
    setDetail(null)
    api(
      data.key + '/account?id=' + encodeURIComponent(current) + '&hops=' + hops,
    )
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
  const accounts = useMemo(
    () => Object.fromEntries((data?.accounts || []).map((a) => [a.id, a])),
    [data],
  )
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
  if (!data) return <main>{error || 'Loading transaction network…'}</main>
  const a = accounts[current],
    ready = detail?.id === a.id,
    close = () => open(null)
  function save(review) {
    const updated = {
      ...reviews,
      [current]: { ...review, updated: new Date().toISOString() },
    }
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
      current + '-case.json',
      JSON.stringify(
        {
          dataset: data.name,
          batch: data.key,
          unit: 'INR paise',
          time: 'Unix seconds UTC',
          account: a,
          review: reviews[a.id],
          hops,
          detail,
          notice:
            'Prioritization only. Temporal paths do not prove identity of funds. Up to 100 recent account events and 100 events per example signal.',
        },
        null,
        2,
      ),
    )
  }
  const start = shortDate(data.start),
    end = shortDate(data.end)
  return (
    <>
      <div className="top">
        <nav>
          <div className="brand">
            <img src="/mark.svg" />
            MuleGraph
          </div>
          <div className="tabs">
            {tabs.map(([text, Icon], i) => (
              <button
                key={text}
                className={tab === i ? 'active' : ''}
                onClick={() => go(i)}
              >
                <Icon />
                {text}
              </button>
            ))}
          </div>
          <div className="right">
            <button className="batch" onClick={() => open('upload')}>
              <i />
              {data.key === 'demo' ? 'Synthetic demo' : 'Imported CSV'}
              <ChevronDown size={14} />
            </button>
            <button
              aria-label="Help"
              className="icon"
              onClick={() => open('help')}
            >
              <CircleHelp />
            </button>
          </div>
        </nav>
      </div>
      <main>
        <div className="heading">
          <div>
            <h1>
              {community
                ? groupName(community)
                : [
                    'Network investigation',
                    'Accounts',
                    'Communities',
                    'Account reviews',
                  ][tab]}
            </h1>
            <div className="source">
              <Database />
              {data.name}
              <em />
              <CalendarDays />
              {start === end ? end : start + ' – ' + end} UTC
            </div>
          </div>
          <div className="row">
            {!tab && (
              <button
                className="bordered"
                disabled={!ready}
                onClick={exportCase}
              >
                <Download />
                Export case
              </button>
            )}
            <button className="primary" onClick={() => open('upload')}>
              <Upload />
              Import CSV
            </button>
          </div>
        </div>
        {error && <p className="error">{error}</p>}
        {!!data.dense && (
          <p className="warn">
            Collector checks used the last 100 events per window for{' '}
            {number(data.dense)} busy accounts.
          </p>
        )}
        {!!data.limited && (
          <p className="warn">
            Search limit reached on {number(data.limited)} starting transfers.
            Some paths may be missing.
          </p>
        )}
        {!tab ? (
          <>
            <Metrics data={data} open={open} />
            <div className="investigation">
              {ready ? (
                <>
                  <Graph
                    key={a.id + hops}
                    {...{ detail, accounts, select, hops, setHops }}
                  />
                  <Inspector
                    {...{ a, detail, open }}
                    review={Object.hasOwn(reviews, current) && reviews[current]}
                    group={(g) => go(1, g)}
                  />
                </>
              ) : (
                <p>Loading account…</p>
              )}
            </div>
            <Directory
              title="Flagged accounts"
              items={data.accounts.filter((a) => a.risk >= 40)}
              {...{ reviews, select }}
            />
          </>
        ) : tab === 2 ? (
          <Directory
            key="groups"
            title="Detected communities"
            items={groups}
            communities
            select={(name) => go(1, groups.find((g) => g.id === name).group)}
          />
        ) : (
          <>
            {!!community && (
              <button className="textbtn back" onClick={() => go(2)}>
                <ChevronLeft /> All communities
              </button>
            )}
            <Directory
              key={tab + '-' + community}
              title={
                tab === 3
                  ? 'Reviewed accounts'
                  : community
                    ? 'Community members'
                    : 'All accounts'
              }
              items={data.accounts.filter(
                (a) =>
                  (!community || a.group === community) &&
                  (tab !== 3 || Object.hasOwn(reviews, a.id)),
              )}
              {...{ reviews, select }}
            />
          </>
        )}
        <div className="footnote">
          Risk scores prioritize human review. They do not establish wrongdoing.
        </div>
      </main>
      {modal === 'paths' && (
        <Modal wide title="Circular paths" close={close}>
          <p>
            Showing {data.paths.length} of {number(data.cycles)} returns in time
            order. Open a path to inspect its transfers. A return can also be a
            refund.
          </p>
          {data.paths.map((path) => (
            <details key={path.map((t) => t.id).join(':')}>
              <summary>
                {[path[0].src, ...path.map((t) => t.dst)].join(' → ')} ·{' '}
                {money(path[0].amount)}
              </summary>
              <Evidence events={path} select={select} />
            </details>
          ))}
        </Modal>
      )}
      {modal === 'upload' && (
        <Modal title="Import transactions" close={close}>
          <Import load={load} reset={demo} />
        </Modal>
      )}
      {modal === 'help' && (
        <Modal title="Investigation guide" close={close}>
          <p>
            Select an account node or table row to explore it. Arrows show
            aggregate value by direction. Change the hop count to expand the
            neighborhood. Drag the canvas to pan.
          </p>
          <p>
            Open a risk signal to trace individual transfers in UTC. Select the
            risk score to inspect model and association points. Use Review
            account to record a disposition or download the ledger.
          </p>
          <p>
            Scores of 40–69 are medium risk and 70–100 are high. Charts cover up
            to 30 active UTC days. Account charts count unique active accounts
            per day. Flags use the full batch.
          </p>
          <p>
            Each Louvain community groups accounts by transfer value. Community
            membership adds no points. Imported data remains on the local server
            until replaced or restarted. Reviews persist in this browser.
          </p>
        </Modal>
      )}
      {modal === 'review' && ready && (
        <Modal wide title={'Review ' + a.id} close={close}>
          <Review
            {...{ detail, save, select }}
            review={Object.hasOwn(reviews, a.id) && reviews[a.id]}
            account={a}
            batch={data.key}
          />
        </Modal>
      )}
      {modal === 'score' && ready && (
        <Modal title={'Risk score · ' + a.id} close={close}>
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
            Isolation Forest compares activity, connections, value, balance of
            flows and duration within this batch. It adds up to 10 points for
            unusual profiles and runs from 32 accounts.
          </p>
          <p>
            Two rounds of value-weighted propagation add up to 18 points from
            senders.{' '}
            {detail.inherited[0] > 0
              ? 'Largest contributor is ' + detail.inherited[1] + '. '
              : ''}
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
        </Modal>
      )}
    </>
  )
}
createRoot(document.getElementById('root')).render(<App />)
