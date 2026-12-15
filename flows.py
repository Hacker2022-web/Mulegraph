"""Find bounded, disjoint payment routes with a common sender and recipient."""

from bisect import bisect_left, bisect_right
from collections import Counter, defaultdict, deque
from dataclasses import asdict
from operator import attrgetter

WINDOW = 1800
MAX_CHECKS = 40
MAX_ROUTES = 12
MAX_BRANCHES = 4
MAX_CASES = 100
time_of = attrgetter("time")


def routes(first, out, limited):
    """Walk transaction successors breadth first. Branches have two or three legs."""
    queue = deque([(first,)])
    checks = found = 0
    while queue:
        path = queue.popleft()
        last = path[-1]
        options = out[last.dst]
        start = bisect_right(options, last.time, key=time_of)
        for i in range(start, len(options)):
            tx = options[i]
            if tx.time > first.time + WINDOW:
                break
            if checks >= MAX_CHECKS or found >= MAX_ROUTES:
                limited.add(first.id)
                return
            checks += 1
            if tx.dst == first.src or tx.dst == first.dst:
                continue
            if not 85 * last.amount <= 100 * tx.amount <= 105 * last.amount:
                continue
            route = path + (tx,)
            if len(route) == 2:
                queue.append(route)
            if 90 * first.amount <= 100 * tx.amount <= 105 * first.amount:
                found += 1
                yield route


def funding(events, first, amount, members, limited):
    """Optional corroboration only. Never infer a specific source of funds."""
    stop = bisect_left(events, first.time, key=time_of)
    for i in range(stop - 1, -1, -1):
        tx = events[i]
        if first.time - tx.time > WINDOW:
            break
        if stop - i > MAX_CHECKS:
            limited.add(first.id)
            break
        if (
            tx.dst == first.src
            and tx.src not in members
            and 90 * tx.amount <= 100 * amount <= 105 * tx.amount
        ):
            return tx


def detect(rows, out, events, risk):
    # Only keep candidate routes for one sender and one rolling window at a time.
    limited, used, cases = set(), set(), []
    support = Counter()

    def finalize(pending, destinations):
        route = pending.popleft()
        first, sink = route[0], route[-1].dst
        sender = first.src
        candidates = destinations[sink]
        candidates.popleft()
        if not candidates:
            del destinations[sink]
            return
        if any(t.id in used for t in route):
            return
        branches = [route]
        members = {sender, *(t.dst for t in route)}
        for i, other in enumerate(candidates):
            if i >= MAX_CHECKS or len(branches) >= MAX_BRANCHES:
                limited.add(first.id)
                break
            if other[-1].time > first.time + WINDOW:
                continue
            if any(t.id in used for t in other) or any(
                t.dst in members for t in other[:-1]
            ):
                continue
            branches.append(other)
            members.update(t.dst for t in other)
        if len(branches) < 2:
            return
        sent = sum(b[0].amount for b in branches)
        received = sum(b[-1].amount for b in branches)
        credit = funding(events[sender], first, sent, members, limited)
        path = sorted((tx for b in branches for tx in b), key=attrgetter("time", "id"))
        used.update(t.id for t in path)
        support[sender, sink] += 1
        cases.append((sender, sink, branches, path, sent, received, credit))

    for payments in out.values():
        if len(payments) < 2 or all(t.dst == payments[0].dst for t in payments):
            continue
        pending = deque()
        destinations = defaultdict(deque)

        for first in payments:
            while pending and pending[0][0].time + WINDOW < first.time:
                finalize(pending, destinations)
            for route in routes(first, out, limited):
                pending.append(route)
                destinations[route[-1].dst].append(route)
        while pending:
            finalize(pending, destinations)

    # Network priority is independent of the existing account risk model.
    counts = Counter(tx.dst for tx in rows)
    ranked = []
    for sender, sink, branches, path, sent, received, credit in cases:
        repeats = support[sender, sink]
        busy = counts[sink] >= 20
        priority = 40 + 15 * bool(credit) + 10 * (repeats > 1) - 15 * busy
        ranked.append(
            {
                "name": "Split and merge",
                "splitter": sender,
                "sink": sink,
                "sent": sent,
                "received": received,
                "duration": path[-1].time - path[0].time,
                "priority": priority,
                "accountFlagged": any(
                    risk[t.src] >= 40 or risk[t.dst] >= 40 for t in path
                ),
                "occurrences": repeats,
                "busySink": busy,
                "funding": credit.id if credit else None,
                "branches": [[t.id for t in b] for b in branches],
                "path": ([credit] if credit else []) + path,
            }
        )
    ranked.sort(
        key=lambda c: (
            c["accountFlagged"],
            -c["priority"],
            c["duration"],
            c["path"][0].id,
        )
    )
    for case in ranked[:MAX_CASES]:
        case["path"] = [asdict(t) for t in case["path"]]
    return {
        "flows": ranked[:MAX_CASES],
        "flowTotal": len(ranked),
        "flowLimited": len(limited),
    }
