"""Rebuild the integrated 50,000-payment demo and audit its planted cases offline."""

import csv
import hashlib
import json
from collections import Counter
from datetime import UTC, datetime, timedelta
from random import Random

from generate import DATA, HEADER

LEDGER = DATA / "network.csv"


def generate_network():
    rng = Random(4100)
    rows = []
    for name in ("transactions.csv", "flows.csv"):
        with (DATA / name).open() as f:
            reader = csv.reader(f)
            assert next(reader) == HEADER
            rows.extend(reader)

    start = datetime(2026, 11, 1, tzinfo=UTC)
    labels = []

    def send(src, dst, rupees, minute, prefix="BG"):
        key = f"{prefix}-{len(rows) + 1:05}"
        rows.append(
            (
                key,
                src,
                dst,
                str(rupees),
                (start + timedelta(minutes=minute)).isoformat(),
            )
        )
        return key

    def bank():
        return f"BK-{rng.randrange(5000):04}"

    # Regular activity outside the case windows connects the examples to the ledger.
    def connect(account):
        send(bank(), account, rng.randrange(200, 2500), rng.randrange(1440))
        send(account, bank(), rng.randrange(250, 3000), 29 * 1440 + rng.randrange(1440))

    for a in ("HUB-01", "END-01", "SRC-01", "HUB-02", "END-02", "ACC-1934", "ACC-3075"):
        connect(a)
    for j in range(24):
        connect(f"ACC-{20000 + 50 * j}")
    # A high-value debit without rapid onward movement, and normal salary payments.
    send("PAYROLL", "SALARY-01", 95000, 4 * 1440 + 540)
    for j in range(1, 6):
        send("SALARY-01", bank(), j * 810, (5 + j * 3) * 1440 + 720)
    for j in range(30):
        send("PAYROLL", bank(), rng.randrange(28000, 98000), 4 * 1440 + 540 + j)
    positive = ["combined", "split", "multi-hop", "repeated", "slow"]
    negative = ["settlement", "different sinks", "mismatch", "tied", "reversed"]
    for category, kind in enumerate(positive + negative):
        for i in range(10):
            group = 10 * category + i
            hub, sink = f"S-{group:02}", f"D-{group:02}"
            if kind == "combined":
                hub = f"ACC-{4100 + i}"
            t = (8 + i) * 1440 + 540 + 5 * category
            if kind == "combined":
                # Five contributions -> one 3-leg return -> two converging branches.
                value = 60000 if not i else rng.randrange(32, 120) * 1000
                for j in range(5):
                    payer = f"IN-{i}{j}"
                    send(payer, hub, (value + 1000) // 5, t + j, "IN")
                    connect(payer)
                send(hub, f"R-{i}A", value + 1000, t + 6, "LOOP")
                send(f"R-{i}A", f"R-{i}B", value + 500, t + 8, "LOOP")
                send(f"R-{i}B", hub, value, t + 10, "LOOP")
                t += 10
            else:
                connect(hub)
            connect(sink)
            if kind == "settlement":
                for j in range(24):
                    send(bank(), sink, rng.randrange(350, 3800), t - 1440 + j * 35)
            expected, members = [], {hub, sink}
            for run in range(2 if kind == "repeated" else 1):
                base = t + run * 2880
                if kind == "combined":
                    parts = [value * 3 // 5, value * 2 // 5]
                else:
                    parts = [rng.randrange(45, 250) * 100 for _ in range(2 + i % 3)]
                    send(f"P-{group}", hub, sum(parts), base, "CREDIT")
                transfers = []
                for j, amount in enumerate(parts):
                    via = f"V-{group:02}{j}"
                    members.add(via)
                    depart = base + 2 + j
                    transfers.append(send(hub, via, amount, depart, "OUT"))
                    if kind == "multi-hop" and j == 0:
                        extra = f"X-{group:02}"
                        members.add(extra)
                        transfers.append(send(via, extra, amount - 20, base + 6, "VIA"))
                        via = extra
                    arrive = (
                        base + 6 + j * 3
                        if kind == "combined"
                        else base + rng.randrange(9, 23)
                    )
                    if kind in ("slow", "tied", "reversed"):
                        arrive = {
                            "slow": depart + 45,
                            "tied": depart,
                            "reversed": depart - 1,
                        }[kind]
                    endpoint = f"{sink}-{j}" if kind == "different sinks" else sink
                    if kind == "different sinks" and j == 0:
                        endpoint = sink
                    members.add(endpoint)
                    pct = (
                        99
                        if kind == "combined"
                        else (42 if kind == "mismatch" else rng.randrange(92, 101))
                    )
                    transfers.append(
                        send(via, endpoint, amount * pct // 100, arrive, "ARR")
                    )
                expected.append(sorted(transfers))
            labels.append(
                {
                    "kind": kind,
                    "positive": kind in positive,
                    "hub": hub,
                    "members": sorted(members),
                    "routes": expected,
                }
            )

    # Add routine transfers within and between 100 local groups.
    while len(rows) < 50000:
        a = rng.randrange(5000)
        b = (
            rng.randrange(5000)
            if rng.random() < 0.08
            else a // 50 * 50 + rng.randrange(50)
        )
        if a != b:
            send(
                f"BK-{a:04}",
                f"BK-{b:04}",
                rng.randrange(50, 9800),
                rng.randrange(43200),
            )
    rng.shuffle(rows)
    return rows, labels


def audit(payload, labels):
    from engine import Network, parse

    rows = parse(payload)
    old, new = Network(rows, detect_flows=False), Network(rows)
    assert old.risk == new.risk
    assert new.flows["flowTotal"] == len(new.flows["flows"])
    routes = {
        tuple(sorted(t for b in case["branches"] for t in b)): case["priority"]
        for case in new.flows["flows"]
    }
    counts = {}
    for lab in labels:
        # A hit must cover the exact planted transfers, including intermediate legs.
        matched = [
            routes[tuple(route)] for route in lab["routes"] if tuple(route) in routes
        ]
        account = max(old.risk[a] for a in lab["members"]) >= 40
        stats = counts.setdefault(
            lab["kind"],
            {
                "positive": lab["positive"],
                "total": 0,
                "v1": 0,
                "v2": 0,
                "exact": 0,
                "routes": 0,
            },
        )
        stats["total"] += 1
        stats["v1"] += int(account)
        stats["v2"] += int(account or max(matched, default=0) >= 40)
        stats["exact"] += len(matched)
        stats["routes"] += len(lab["routes"])
    summary = new.summary()
    return {
        "sha256": hashlib.sha256(payload).hexdigest(),
        "transfers": len(rows),
        "accounts": len(new.risk),
        "communities": len(new.communities),
        "riskBands": Counter(
            "High" if r >= 70 else "Medium" if r >= 40 else "Low"
            for r in new.risk.values()
        ),
        "cycles": summary["cycles"],
        "flows": summary["flowTotal"],
        "checks": counts,
    }


if __name__ == "__main__":
    rows, labels = generate_network()
    with LEDGER.open("w", newline="") as f:
        csv.writer(f, lineterminator="\n").writerows([HEADER, *rows])
    (DATA / "network-labels.json").write_text(json.dumps(labels, indent=2) + "\n")
    report = audit(LEDGER.read_bytes(), labels)
    (DATA / "network-results.json").write_text(json.dumps(report, indent=2) + "\n")
    print(report)
