import React, { useState } from 'react'
import { ChevronRight, Database, ListChecks, BookOpen, Play } from 'lucide-react'
import { number, tier } from './common'

export function Ledger({ data, groups, go, open, startCase }) {
  const counts = { High: 0, Medium: 0, Low: 0 }
  for (const a of data.accounts) counts[tier(a)]++
  return (
    <section className="ledger" aria-label="Entire ledger">
      <div className="ledger-totals">
        <Database />
        <span>
          <b>{number(data.count)}</b> transfers
        </span>
        <button onClick={() => go(1)}>
          <b>{number(data.accounts.length)}</b> accounts
        </button>
        <button onClick={() => go(2)}>
          <b>{number(groups.length)}</b> communities
        </button>
      </div>
      <div className="ledger-risk">
        {Object.entries(counts).map(([level, n]) => (
          <button
            key={level}
            className={level}
            onClick={() => go(1, level)}
            aria-label={level + ' risk accounts'}
          >
            <i />
            {level} <b>{number(n)}</b>
          </button>
        ))}
      </div>
      <a className="case-link" href="/?case=cbi"><BookOpen />CBI case<span> study</span></a>
      {data.key === 'cbi' && (
        <button className="test-cases" onClick={startCase}><Play /> Replay</button>
      )}
      {data.key === 'network' && (
        <button className="test-cases" onClick={() => open('examples')}>
          <ListChecks /> Test cases
        </button>
      )}
    </section>
  )
}

// These bookmarks are for the built-in ledger only. They never enter the detector.
const examples = [
  ['ACC-4100', 'Collection, loop and split', 'Five contributors, one return and two branches.'],
  ['ACC-1042', 'Circular payments', 'Trace a four-minute loop and a five-hop chain.'],
  ['ACC-30020', 'Possible mule', 'Six senders followed by a single large payment.'],
  ['ACC-30011', 'Multi-hop layering', 'Follow a five-payment chain through four intermediaries.'],
  ['HUB-01', 'Split without account flags', 'Two routes deliver ₹29,700 to one recipient.'],
  ['HUB-02', 'Unequal paths', 'Three branches. One takes an extra hop.'],
  ['S-30', 'Repeated routes', 'The same endpoints appear two days apart.'],
  ['SALARY-01', 'Ordinary salary', 'A ₹95,000 credit followed by routine spending.'],
  ['S-50', 'Merchant settlement', 'A legitimate flow that the split rule catches.'],
  ['ACC-38000', 'Group collection', 'A legitimate pool that triggers an account flag.'],
  ['S-40', 'Slow split', 'Onward transfers take 45 minutes and escape the rule.'],
  ['S-80', 'Simultaneous entries', 'Tied timestamps cannot establish an order.'],
]
export function Examples({ accounts, select, audit }) {
  const [results, setResults] = useState(false)
  return (
    <>
      <div className="switch example-switch">
        <button aria-pressed={!results} onClick={() => setResults(false)}>
          Explore cases
        </button>
        {audit && (
          <button aria-pressed={results} onClick={() => setResults(true)}>
            Test results
          </button>
        )}
      </div>
      {results ? (
        <Results audit={audit} />
      ) : (
        <>
          <p>
            Open any account in this synthetic ledger. The descriptions explain the test setup.
            Scores come from the analysis.
          </p>
          {examples.map(([id, title, reason]) => {
            const a = accounts[id]
            if (!a) return null
            return (
              <button key={id} className="example-row" onClick={() => select(id)}>
                <span>
                  <b>{title}</b>
                  <small>
                    {id} · {reason}
                  </small>
                </span>
                <span className={'badge ' + tier(a)}>
                  <i />
                  {tier(a)} · {a.risk}
                </span>
                <ChevronRight />
              </button>
            )
          })}
        </>
      )}
    </>
  )
}

function Results({ audit }) {
  const checks = Object.entries(audit.checks)
  const count = (positive, key) =>
    checks.filter(([, r]) => r.positive === positive).reduce((n, [, r]) => n + r[key], 0)
  return (
    <>
      <p>
        Offline check of 100 planted networks in this ledger. V1 flags any branch account scoring at
        least 40. V2 also accepts an exact match of branch transfer IDs with at least 40 flow
        priority points.
      </p>
      <div className="test-summary">
        {[true, false].map((pos) => (
          <div key={String(pos)}>
            <span>{pos ? 'Suspicious cases found' : 'Legitimate cases flagged'}</span>
            <b>
              {count(pos, 'v1')} → {count(pos, 'v2')} <small>of {count(pos, 'total')}</small>
            </b>
          </div>
        ))}
      </div>
      <div className="scroll">
        <table className="audit">
          <thead>
            <tr>
              <th>Scenario</th>
              <th>Cases</th>
              <th>V1 flags</th>
              <th>V2 flags</th>
            </tr>
          </thead>
          <tbody>
            {checks.map(([name, r]) => (
              <tr key={name}>
                <td>{name}</td>
                <td>{r.total}</td>
                <td>{r.v1}</td>
                <td>{r.v2}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        V2 missed the slow routes and flagged legitimate settlements. These are synthetic scenario
        counts, not a bank accuracy estimate. Repeated payments count once per test case.
      </p>
    </>
  )
}

// Each mark is an account, clustered by the community found in the weighted graph.
// Combine marks into paths so a thousand members do not create a thousand DOM nodes.
export function CommunityMap({ accounts, groups, inspect }) {
  const [hover, setHover] = useState(null)
  const clusters = React.useMemo(() => {
    const ordered = [...groups]
      .sort((a, b) => b.flagged - a.flagged || b.count - a.count || a.group - b.group)
      .slice(0, 200)
    const map = new Map(
      ordered.map((g) => [g.group, { ...g, index: 0, paths: { High: '', Medium: '', Low: '' } }]),
    )
    for (const a of accounts) {
      const g = map.get(a.group)
      if (!g) continue
      const i = g.index++
      const radius = Math.sqrt(i) * Math.min(3, 25 / Math.sqrt(g.count))
      const x = 28 + radius * Math.cos(i * 2.4),
        y = 28 + radius * Math.sin(i * 2.4)
      g.paths[tier(a)] += 'M' + x.toFixed(1) + ' ' + y.toFixed(1) + 'h.01'
    }
    return Array.from(map.values())
  }, [accounts, groups])
  const total = clusters.reduce((sum, c) => sum + c.count, 0)
  return (
    <section className="community-map">
      <div className="spread">
        <h2>{number(total)} accounts by community</h2>
        <span>
          {hover
            ? hover.id + ' · ' + number(hover.count) + ' accounts · ' + hover.flagged + ' flagged'
            : 'Select a cluster to inspect its members'}
        </span>
      </div>
      <div className="clusters">
        {clusters.map((g) => (
          <button
            key={g.group}
            aria-label={g.id + ', ' + g.count + ' accounts, ' + g.flagged + ' flagged'}
            onPointerEnter={() => setHover(g)}
            onPointerLeave={() => setHover(null)}
            onFocus={() => setHover(g)}
            onBlur={() => setHover(null)}
            onClick={() => inspect(g.group)}
          >
            <svg viewBox="0 0 56 56" aria-hidden="true">
              {['Low', 'Medium', 'High'].map((level) => (
                <path
                  key={level}
                  className={level}
                  d={g.paths[level]}
                  strokeLinecap="round"
                  strokeWidth={level === 'Low' ? 2.05 : 3.25}
                />
              ))}
            </svg>
          </button>
        ))}
      </div>
      <p>
        One dot per account. Groups with more flags appear first.{' '}
        {groups.length > clusters.length && 'Showing the first 200 groups. '}Positions within a
        group carry no risk information.
      </p>
    </section>
  )
}
