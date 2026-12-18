"""Fictional, deterministic test ledger inspired by the CBI's public description.

Only the date, collector amount and broad fan-out come from the release.
Scores, paths and the alert event are produced by the ordinary batch engine.
"""

import csv
from dataclasses import asdict
from datetime import datetime, timedelta
from functools import lru_cache
from io import StringIO
from random import Random

from engine import Network, parse
from generate import HEADER

CBI_SOURCE = "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2149124&lang=2&reg=48"
MHA_SOURCE = "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2287039&lang=1&reg=3"
BOARD_URL = "https://mulegraph-delta.vercel.app/?case=cbi"
HUB = "COL-01"


def divide(total, weights):
    """Keep every rupee, including any integer division remainder."""
    divisor = sum(weights)
    parts = [total * w // divisor for w in weights]
    parts[-1] += total - sum(parts)
    return parts


@lru_cache(maxsize=1)
def ledger():
    rng = Random(381)
    start = datetime.fromisoformat("2025-07-02T09:00:00+05:30")
    out = StringIO()
    writer = csv.writer(out)
    writer.writerow(HEADER)
    counter = 0

    def pay(src, dst, rupees, seconds):
        nonlocal counter
        counter += 1
        when = clock + timedelta(seconds=seconds)
        writer.writerow([f"SIM-{counter:04}", src, dst, rupees, when.isoformat()])

    # Twelve separate windows total INR 38,100,000 at the collector.
    totals = [3_175_000] + divide(34_925_000, [rng.randint(80, 120) for _ in range(11)])
    for wave, total in enumerate(totals):
        clock = start + timedelta(hours=wave)
        credits = [400000, 475000, 525000, 650000, 620000, 505000]
        payouts = [
            372000,
            325500,
            358000,
            409000,
            281500,
            380000,
            399000,
            306000,
            312250,
        ]
        if wave:
            credits = divide(total, [rng.randint(65, 130) for _ in range(6)])
            payouts = divide(
                total * 99 // 100, [rng.randint(70, 120) for _ in range(9)]
            )
        for i, amount in enumerate(credits):
            pay(f"P-{6 * wave + i + 1:02}", HUB, amount, i * 60)
        relays = [f"R-{9 * wave + i + 1:03}" for i in range(9)]
        for i, (relay, amount) in enumerate(zip(relays, payouts)):
            pay(HUB, relay, amount, (6 + i) * 60)
        # One large payment per relay is visible in the guided excerpt.
        # The other 19 per relay remain in the full, downloadable ledger.
        for i, (relay, amount) in enumerate(zip(relays, payouts)):
            pay(relay, f"D-{180 * wave + i + 1:04}", amount * 90 // 100, (15 + i) * 60)
        for i, (relay, amount) in enumerate(zip(relays, payouts)):
            small = divide(amount * 9 // 100, [rng.randint(1, 9) for _ in range(19)])
            for j, part in enumerate(small):
                pay(
                    relay,
                    f"D-{180 * wave + 10 + i * 19 + j:04}",
                    part,
                    2700 + i * 57 + j * 3,
                )
    return out.getvalue().encode()


@lru_cache(maxsize=1)
def network():
    return Network(parse(ledger()))


def study():
    net = network()
    path = net.rows[:24]
    evidence = net.signals[HUB]["Mule pattern"]
    received = sum(t.amount for t in evidence if t.dst == HUB)
    forwarded = sum(t.amount for t in evidence if t.src == HUB)
    relays = {t.dst for t in net.out[HUB]}
    return {
        "hub": HUB,
        "received": sum(t.amount for t in net.events[HUB] if t.dst == HUB),
        "payers": len({t.src for t in net.events[HUB] if t.dst == HUB}),
        "relays": len(relays),
        "downstream": len({t.dst for a in relays for t in net.out[a]}),
        "path": [asdict(t) for t in path],
        "trigger": evidence[-1].id,
        "minutes": (evidence[-1].time - evidence[0].time) // 60,
        "credit": received,
        "debit": forwarded,
        "signals": list(net.signals[HUB]),
        "risk": net.risk[HUB],
        "cbi": CBI_SOURCE,
        "mha": MHA_SOURCE,
    }
