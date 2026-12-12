import React, { useState } from 'react'
import {
  Search,
  ListFilter,
  ChevronDown,
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Check,
  FileSpreadsheet,
} from 'lucide-react'
import { tier, number, money, groupName, moment, api } from './common'
function Risk({ a }) {
  return (
    <span className={'badge ' + tier(a)}>
      <i />
      {tier(a)} risk
    </span>
  )
}
export function Directory({ items, select, title, reviews, communities = false }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(0)
  const [sort, setSort] = useState(['risk', -1])
  const filtered = items.filter(
    (a) => a.id.toLowerCase().includes(query.toLowerCase()) && (!filter || filter === tier(a)),
  )
  const [key, dir] = sort
  filtered.sort((a, b) => dir * (key === 'id' ? a.id.localeCompare(b.id) : a[key] - b[key]))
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
              placeholder={communities ? 'Search communities' : 'Search accounts'}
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
                      {(Object.hasOwn(reviews, a.id) && reviews[a.id]?.status) || 'Unreviewed'}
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
        <p className="empty">No matching {communities ? 'communities' : 'accounts'}.</p>
      )}
      <footer>
        <span>
          {part.length ? page * 10 + 1 : 0}–{page * 10 + part.length} of {number(filtered.length)}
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

export function Evidence({ events, select }) {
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
export function Review({ save, review, detail, select, batch, account }) {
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
          <select name="status" defaultValue={review?.status || 'Investigating'}>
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
          href={'/api/' + batch + '/history?id=' + encodeURIComponent(account.id)}
          download={account.id + '.csv'}
        >
          Download all CSV
        </a>
      </div>
      <Evidence events={detail.events} select={select} />
    </>
  )
}

export function Import({ load, reset }) {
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
        Use synthetic or de-identified INR transfers. The local server keeps one imported batch in
        memory. Importing another replaces it.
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
        <button type="button" className="textbtn" disabled={busy} onClick={reset}>
          Restore demo
        </button>
        <button disabled={busy} className="primary">
          {busy ? 'Analyzing…' : 'Analyze CSV'}
        </button>
      </div>
    </form>
  )
}
