import React, { useState } from 'react'
import { ArrowRight, FileDown, GitMerge, Play, ArrowUpRight } from 'lucide-react'
import { money, moment, number, tier } from './common'

const duration = (s) =>
  [Math.floor(s / 60) ? Math.floor(s / 60) + ' min' : '', s % 60 ? (s % 60) + ' sec' : '']
    .filter(Boolean)
    .join(' ')

export function FlowList({ data, replay, initial = '' }) {
  const [query, setQuery] = useState(initial)
  const [filter, setFilter] = useState('')
  const term = query.trim().toLowerCase()
  const matching = data.flows.filter(
    (f) =>
      (filter === 'additional'
        ? !f.accountFlagged
        : filter === 'linked'
          ? f.accountFlagged
          : filter === 'repeat'
            ? f.occurrences > 1
            : true) &&
      (!term ||
        f.path.some((t) => [t.id, t.src, t.dst].some((id) => id.toLowerCase().includes(term)))),
  )
  return (
    <>
      <h3>Split and merge</h3>
      <p>
        Several branches from one account reach the same recipient within 30 minutes. Cases without
        an existing account flag appear first, then higher priorities.
      </p>
      {data.flowTotal > 0 && (
        <>
          <div className="flow-search">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search flow cases"
              placeholder="Account or transfer ID"
            />
            <select
              aria-label="Filter flow cases"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="">All routes</option>
              <option value="additional">No account flags</option>
              <option value="linked">Flagged accounts</option>
              <option value="repeat">Repeated routes</option>
            </select>
          </div>
          <p>
            {matching.length} of {number(data.flowTotal)} cases · {data.name}
            {data.flowTotal > data.flows.length && ' · Search covers the first 100 cases'}
          </p>
        </>
      )}
      {matching.map((f) => (
        <button key={f.branches[0][0]} className="flow-row spread" onClick={() => replay(f)}>
          <span>
            <b>
              {f.splitter} → {f.sink}
            </b>
            <small>
              {f.branches.length} branches · {money(f.received)} received · {duration(f.duration)} ·{' '}
              {f.priority} priority points
            </small>
            <small>
              {moment(f.path[f.funding ? 1 : 0].time)} UTC ·{' '}
              {f.accountFlagged ? 'Includes a flagged account' : 'No account flags'}
              {f.occurrences > 1 && ' · Repeated'}
            </small>
          </span>
          <Play />
        </button>
      ))}
      {!matching.length && <p className="impact">No matching routes found in {data.name}.</p>}
      <div className="study">
        <h3>Three companies, one recipient</h3>
        <p>
          India’s Enforcement Directorate describes three companies paying one intermediary in an
          alleged kickback case.{' '}
          <a
            href="https://enforcementdirectorate.gov.in/media/5y2bfhhj/annual_report_24-25.pdf#page=57"
            target="_blank"
            rel="noreferrer"
          >
            ED annual report, p. 57 <ArrowUpRight />
          </a>
        </p>
        <p>
          Our demo uses fictional transfers. The report documents the convergence. The initial
          split, timing and branch amounts are invented.
        </p>
        {data.key === 'network' && (
          <button
            className="primary"
            onClick={() => replay(data.flows.find((f) => f.splitter === 'HUB-01'))}
          >
            <Play /> Replay HUB-01
          </button>
        )}
      </div>
    </>
  )
}

export function FlowInspector({ flow, open, exportCase, select, accounts, replay }) {
  const byId = new Map(flow.path.map((t) => [t.id, t]))
  const retention = Math.round((1000 * flow.received) / flow.sent) / 10
  return (
    <aside className="inspector flow-inspector">
      <div className="inspector-head spread">
        <h2>
          <GitMerge /> Flow inspector
        </h2>
        <button className="textbtn" onClick={() => open('flows')}>
          All cases <ArrowUpRight />
        </button>
      </div>
      <div className="case-body">
        <div className="identity">
          <h2>{money(flow.received)}</h2>
          <p>
            reached <b>{flow.sink}</b> in {duration(flow.duration)} from the first split.
          </p>
        </div>
        <div className="flow-ratio">
          <div className="spread">
            <span>Split by {flow.splitter}</span>
            <b>{money(flow.sent)}</b>
          </div>
          <div className="spread">
            <span>Received by {flow.sink}</span>
            <b>{retention}%</b>
          </div>
        </div>
        <button
          className={'flow-hub spread ' + tier(accounts[flow.splitter])}
          onClick={() => select(flow.splitter)}
        >
          {flow.splitter}{' '}
          <span className="badge">
            <i />
            {tier(accounts[flow.splitter])} risk · {accounts[flow.splitter].risk}/100{' '}
            <ArrowUpRight />
          </span>
        </button>
        {flow.leadIn && (
          <button className="textbtn flow-mode" onClick={() => replay(flow, !flow.joined)}>
            <Play />
            {flow.joined ? 'Replay split only' : 'Replay linked sequence'}
          </button>
        )}
        {flow.funding && (
          <p>
            {byId.get(flow.funding).src} sent {money(byId.get(flow.funding).amount)} to{' '}
            {flow.splitter} before the split.
          </p>
        )}
        <h3>{flow.branches.length} branches</h3>
        {flow.branches.map((ids) => {
          const steps = ids.map((id) => byId.get(id))
          return (
            <div className="flow-leg spread" key={ids[0]}>
              <span>
                {steps
                  .slice(1)
                  .map((t) => t.src)
                  .join(' → ')}
              </span>
              <b>
                {money(steps[0].amount)} <ArrowRight /> {money(steps.at(-1).amount)}
              </b>
            </div>
          )
        })}
        <p>
          {flow.priority} flow priority points ·{' '}
          {flow.occurrences > 1 ? flow.occurrences + ' matching routes' : 'Single occurrence'}
          {flow.busySink && ' · Busy recipient'}
        </p>
        <p className="flow-comparison">
          {flow.accountFlagged
            ? 'V1 flagged an account on this route.'
            : 'V1 flagged no accounts on these branches.'}{' '}
          V2 links the payments into one case.
        </p>
        <p>Settlement payments can look similar. Check ownership and purpose before escalating.</p>
      </div>
      <div className="case-actions">
        <button className="primary review" onClick={() => open('flow-evidence')}>
          View {flow.path.length} transfers
        </button>
        <button
          className="bordered"
          aria-label="Export case"
          title="Export case"
          onClick={exportCase}
        >
          <FileDown />
        </button>
      </div>
    </aside>
  )
}
