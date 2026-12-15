"""Batch analysis of directed INR transfers. All amounts are integer paise."""

import csv
import re
from bisect import bisect_right
from collections import Counter, defaultdict
from dataclasses import asdict, dataclass
from datetime import UTC, datetime
from io import StringIO
from operator import attrgetter

import networkx as nx
from sklearn.ensemble import IsolationForest

from flows import detect
from generate import HEADER

MAX_ROWS = 100_000
MAX_EXPANSIONS = 80
POINTS = {"Circular flow": 30, "Mule pattern": 42, "Rapid movement": 22, "Layering": 22}


@dataclass(frozen=True, slots=True)
class Transfer:
    id: str
    src: str
    dst: str
    amount: int
    time: int


def parse(payload):
    reader = csv.reader(StringIO(payload.decode("utf-8-sig"), newline=""), strict=True)
    headers = next(reader, [])
    if len(headers) != len(HEADER) or set(headers) != set(HEADER):
        raise ValueError("Required CSV columns are " + ", ".join(HEADER))
    rows, seen = [], set()
    for row in reader:
        if not row:
            continue
        if len(rows) >= MAX_ROWS:
            raise ValueError(f"Upload up to {MAX_ROWS:,} transactions.")
        try:
            fields = dict(zip(headers, row, strict=True))
            key, a, b, value, stamp = (fields[k].strip() for k in HEADER)
            if not all(
                re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,47}", s) for s in (key, a, b)
            ):
                raise ValueError(
                    "IDs must be 1–48 letters, digits, underscores, dots or hyphens and start with a letter or digit."
                )
            if key in seen or a == b:
                raise ValueError("Duplicate transaction ID or self transfer.")
            if not re.fullmatch(r"[0-9]{1,10}(?:[.]\d{1,2})?", value):
                raise ValueError(
                    "Expected a positive INR amount with up to two decimal places."
                )
            rupees, _, fraction = value.partition(".")
            amount = int(rupees) * 100 + int(fraction.ljust(2, "0"))
            if not amount:
                raise ValueError("Amount must be positive.")
            dt = datetime.fromisoformat(stamp)
            if dt.tzinfo is None or dt.microsecond:
                raise ValueError(
                    "Supply an ISO timestamp with timezone and whole seconds."
                )
            utc = dt.astimezone(UTC)
            if not 1970 <= utc.year <= 2099:
                raise ValueError("Use dates from 1970 through 2099.")
            rows.append(Transfer(key, a, b, amount, int(utc.timestamp())))
            seen.add(key)
        except (ValueError, OverflowError) as exc:
            raise ValueError(f"Line {reader.line_num} — {exc}") from exc
    if not rows:
        raise ValueError("No transactions found.")
    if sum(t.amount for t in rows) > 2**53 - 1:
        raise ValueError("Batch total exceeds the supported range for exact paise.")
    return sorted(rows, key=attrgetter("time", "id"))


class Network:
    def __init__(self, rows, *, timing_baseline=None, detect_flows=True):
        self.rows = rows
        self.events = defaultdict(list)
        self.out = defaultdict(list)
        # A timing-only experiment keeps the same counterparties and values.
        # Reuse the projection, communities and fitted forest so a different
        # row order cannot change the scores of unrelated accounts.
        self.graph = timing_baseline.graph if timing_baseline else nx.Graph()
        self.detector = timing_baseline.detector if timing_baseline else None
        self.signals = defaultdict(dict)
        self.cycles = []
        self.cycle_days = Counter()
        self.limited = 0
        self.dense = set()
        for tx in rows:
            self.out[tx.src].append(tx)
            self.events[tx.src].append(tx)
            self.events[tx.dst].append(tx)
            if timing_baseline:
                continue
            g = self.graph
            if not g.has_edge(tx.src, tx.dst):
                g.add_edge(tx.src, tx.dst, weight=0)
            g[tx.src][tx.dst]["weight"] += tx.amount
        self.communities = (
            timing_baseline.communities
            if timing_baseline
            else nx.community.louvain_communities(self.graph, seed=17)
        )
        self.membership = {
            a: i for i, group in enumerate(self.communities, 1) for a in group
        }
        self.trace()
        self.collectors()
        self.score()
        self.flows = (
            detect(rows, self.out, self.events, self.risk) if detect_flows else {}
        )
        for flow in self.flows.get("flows", []):
            self.link_evidence(flow)
        self.order = sorted(self.events, key=lambda a: (-self.risk[a], a))

    def link_evidence(self, flow):
        """Only join signals sharing a transfer, never just the same account."""
        signals = self.signals[flow["splitter"]]
        loop = signals.get("Circular flow", [])
        if not loop or loop[-1].id != flow["funding"]:
            return
        prior = list(loop[:-1])
        collection = signals.get("Mule pattern", [])
        if collection and collection[-1] == loop[0]:
            prior = collection[:-1] + prior
        flow["leadIn"] = [asdict(t) for t in prior]
        flow["loopLength"] = len(loop)

    def remember(self, account, kind, path):
        prev = self.signals[account].get(kind)
        if not prev or (kind == "Layering" and len(path) > len(prev)):
            self.signals[account][kind] = path

    def trace(self):
        # Start at each transfer to allow different chronological rotations of a cycle.
        for first in self.rows:
            stack = [([first], [first.src, first.dst])]
            checked = 0
            while stack:
                path, nodes = stack.pop()
                prev = path[-1]
                options = self.out[prev.dst]
                start = bisect_right(options, prev.time, key=attrgetter("time"))
                for i in range(start, len(options)):
                    tx = options[i]
                    if tx.time - prev.time > 1800 or tx.time - first.time > 3600:
                        break
                    if checked >= MAX_EXPANSIONS:
                        self.limited += 1
                        stack.clear()
                        break
                    checked += 1
                    if not 85 * prev.amount <= 100 * tx.amount <= 105 * prev.amount:
                        continue
                    route = path + [tx]
                    if tx.dst == first.src:
                        self.cycle_days[tx.time // 86400] += 1
                        if len(self.cycles) < 500:
                            self.cycles.append(route)
                        for a in nodes:
                            self.remember(a, "Circular flow", route)
                    elif tx.dst not in nodes:
                        if len(route) == 2 and tx.time - prev.time <= 900:
                            self.remember(prev.dst, "Rapid movement", route)
                        if len(route) >= 3:
                            for a in nodes[1:]:
                                self.remember(a, "Layering", route)
                        if len(route) < 5:
                            stack.append((route, nodes + [tx.dst]))

    def collectors(self):
        # Require an ordered collection before forwarding, limiting evidence to 100 events.
        for a, events in self.events.items():
            if len(events) < 5:
                continue
            senders = defaultdict(int)
            left = incoming = outgoing = 0
            for j, tx in enumerate(events):
                if j >= 100 and events[j - 100].time >= tx.time - 1800:
                    self.dense.add(a)
                while events[left].time < tx.time - 1800 or j - left >= 100:
                    old = events[left]
                    if old.dst == a:
                        incoming -= old.amount
                        senders[old.src] -= 1
                        if not senders[old.src]:
                            del senders[old.src]
                    else:
                        outgoing -= old.amount
                    left += 1
                if tx.dst == a:
                    incoming += tx.amount
                    senders[tx.src] += 1
                else:
                    outgoing += tx.amount
                    if (
                        len(senders) >= 4
                        and 80 * incoming <= 100 * outgoing <= 110 * incoming
                    ):
                        window = events[left : j + 1]
                        # No debit before the fourth contributor, or tied with it,
                        # can count toward the required pass-through.
                        credits, onward, qualified = set(), 0, None
                        for e in window:
                            if e.dst == a:
                                credits.add(e.src)
                                if len(credits) == 4 and qualified is None:
                                    qualified = e.time
                            elif qualified is not None and e.time > qualified:
                                onward += e.amount
                        if 100 * onward >= 80 * incoming:
                            self.remember(a, "Mule pattern", window)
                            break

    def score(self):
        features = []
        for a, events in self.events.items():
            total = sum(t.amount for t in events)
            sent = sum(t.amount for t in self.out[a])
            features.append(
                [
                    len(events),
                    self.graph.degree(a),
                    len(self.out[a]),
                    total,
                    min(sent, total - sent) / total,
                    events[-1].time - events[0].time,
                ]
            )
        self.anomaly = dict.fromkeys(self.events, 0)
        if len(features) >= 32:
            if self.detector is None:
                self.detector = IsolationForest(n_estimators=80, random_state=17).fit(
                    features
                )
            self.anomaly = {
                a: min(10, max(0, round(-float(s) * 50)))
                for a, s in zip(self.events, self.detector.decision_function(features))
            }
        base = {
            a: min(100, self.anomaly[a] + sum(POINTS[k] for k in self.signals[a]))
            for a in self.events
        }
        # Association only. Two synchronous rounds weighted by each counterparty's
        # share of the recipient's total inbound value, with a floor on the denominator.
        incoming = defaultdict(lambda: defaultdict(int))
        for t in self.rows:
            incoming[t.dst][t.src] += t.amount
        self.risk = base.copy()
        self.inherited = {}
        for _ in range(2):
            for a, flows in incoming.items():
                divisor = max(100_000, sum(flows.values()))
                parts = {
                    other: 0.18 * value * self.risk[other] / divisor
                    for other, value in flows.items()
                }
                self.inherited[a] = (
                    min(100 - base[a], round(sum(parts.values()))),
                    max(parts, key=parts.get),
                )
            self.risk = {a: base[a] + self.inherited.get(a, (0, None))[0] for a in base}

    def context_links(self):
        """A small, reproducible sample of actual links for the distant clusters."""
        links = []
        for group in sorted(self.communities, key=len, reverse=True)[:28]:
            members = set(sorted(group)[:48])
            for a in sorted(members):
                neighbors = (b for b in self.graph[a] if b in members and a < b)
                for b in sorted(neighbors, key=lambda b: -self.graph[a][b]["weight"])[
                    :3
                ]:
                    links.append((a, b))
        return links

    def summary(self):
        accounts = []
        for a in self.order:
            accounts.append(
                {
                    "id": a,
                    "risk": self.risk[a],
                    "group": self.membership[a],
                    "volume": sum(e.amount for e in self.events[a]),
                    "count": len(self.events[a]),
                    "signals": sorted(self.signals[a], key=POINTS.get, reverse=True),
                }
            )
        # Daily counts reflect activity on accounts ranked over the full batch.
        days = defaultdict(lambda: [set(), 0, set(), 0])
        for e in self.rows:
            day = days[e.time // 86400]
            day[0].update([e.src, e.dst])
            day[1] += 1
            day[2].update(a for a in (e.src, e.dst) if self.risk[a] >= 40)
        for day, count in self.cycle_days.items():
            days[day][3] = count
        series = [[len(a), n, len(f), c] for a, n, f, c in days.values()]
        return {
            **self.flows,
            "accounts": accounts,
            "context": self.context_links(),
            "cycles": sum(self.cycle_days.values()),
            "paths": [[asdict(e) for e in path] for path in self.cycles],
            "count": len(self.rows),
            "start": self.rows[0].time,
            "end": self.rows[-1].time,
            "series": series,
            "limited": self.limited,
            "dense": len(self.dense),
        }

    def detail(self, a, hops):
        # Bounded breadth-first neighborhood, preferring scored neighbors then value.
        shown = {a: 0}
        frontier = [a]
        truncated = False
        for depth in range(1, hops + 1):
            nxt = []
            for node in frontier:
                others = sorted(
                    (b for b in self.graph[node] if b not in shown),
                    key=lambda b: (-self.risk[b], -self.graph[node][b]["weight"], b),
                )
                for b in others:
                    if len(shown) >= 18:
                        truncated = True
                        break
                    shown[b] = depth
                    nxt.append(b)
            frontier = nxt
        edges = defaultdict(int)
        timeline = []
        for b in shown:
            for t in self.out[b]:
                if t.dst in shown:
                    edges[b, t.dst] += t.amount
                    timeline.append(t)
        timeline.sort(key=attrgetter("time", "id"))
        signals = [
            {
                "name": k,
                "points": POINTS[k],
                "path": [asdict(t) for t in path[:100]],
                "count": len(path),
            }
            for k, path in self.signals[a].items()
        ]
        signals.sort(key=lambda s: -s["points"])
        return {
            "id": a,
            "timeline": [asdict(t) for t in timeline[-500:]],
            "timelineTotal": len(timeline),
            "depth": shown,
            "edges": [{"src": x, "dst": y, "amount": v} for (x, y), v in edges.items()],
            "truncated": truncated,
            "signals": signals,
            "anomaly": self.anomaly[a],
            "inherited": self.inherited.get(a, (0, None)),
            "events": [asdict(t) for t in self.events[a][-100:][::-1]],
            "sent": sum(t.amount for t in self.out[a]),
        }
