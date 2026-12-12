"""Reproducible synthetic INR traffic. Labels are kept out of the input CSV."""

import csv
from datetime import UTC, datetime, timedelta
from pathlib import Path
from random import Random

DATA = Path(__file__).parent / "data"
HEADER = ["transaction_id", "source", "target", "amount", "timestamp"]


def generate(seed=42, background=12000, groups=24):
    rng = Random(seed)
    start = datetime(2026, 11, 1, tzinfo=UTC)
    rows, labels = [], {}

    def transfer(a, b, amount, minute):
        rows.append(
            (
                f"TX-{len(rows) + 1:06}",
                f"ACC-{a}",
                f"ACC-{b}",
                str(amount),
                (start + timedelta(minutes=minute)).isoformat(),
            )
        )

    def mark(ids, pattern):
        for node in ids:
            labels[f"ACC-{node}"] = pattern

    # Ordinary local payments with occasional cross-community transfers.
    for i in range(background):
        block = 20000 + rng.randrange(groups) * 50
        a, b = rng.sample(range(block, block + 50), 2)
        if rng.random() < 0.04:
            b = rng.randrange(20000, 20000 + groups * 50)
        if a != b:
            transfer(
                a,
                b,
                rng.randint(80, 9200) if i % 230 else rng.randint(50000, 75000),
                rng.randrange(30 * 1440),
            )

    # A circular route intersects a collector and two onward chains.
    t = 27 * 1440 + 610
    for a, b, amount, dt in [
        (1934, 2198, 9200, -820),
        (6571, 2198, 5300, -510),
        (4632, 5107, 7700, -920),
        (8263, 3356, 5100, -375),
        (2198, 1042, 28000, -9),
        (5107, 1042, 26000, -6),
        (6439, 1042, 2300, -4),
        (1042, 7821, 30000, 0),
        (7821, 3356, 29500, 2),
        (3356, 1042, 29000, 4),
        (1042, 8912, 27500, 6),
        (1042, 4063, 25500, 8),
        (8912, 5390, 27000, 10),
        (4063, 7245, 25000, 12),
        (5390, 3075, 26500, 15),
        (7245, 8206, 24400, 16),
        (7821, 1158, 9400, 430),
        (8912, 9654, 5700, 570),
        (4063, 2870, 6100, 880),
    ]:
        transfer(a, b, amount, t + dt)
    mark([1042, 7821, 3356, 8912, 4063, 5390, 7245], "mixed")

    for i in range(18):
        a = 30000 + i * 10
        base = rng.randint(10000, 45000)
        t = rng.randrange(29 * 1440)
        if i % 3 == 0:
            for j in range(3):
                transfer(a + j, a + (j + 1) % 3, base - 100 * j, t + 4 * j)
            mark(range(a, a + 3), "cycle")
        elif i % 3 == 1:
            for j in range(5):
                transfer(a + j, a + j + 1, base - 120 * j, t + j * 6)
            mark(range(a + 1, a + 5), "layering")
        else:
            for j in range(6):
                transfer(a + j + 1, a, base, t + j)
            transfer(a, a + 7, base * 6 - 250, t + 8)
            mark([a], "collector")
    # Legitimate group collections resemble suspicious funnels.
    for a in (38000, 38010, 38020):
        for j in range(5):
            transfer(a + j + 1, a, 1400, 150 + j)
        transfer(a, a + 6, 7000, 160)
    # Slow relays intentionally fall outside the detection windows.
    for j in range(4):
        a = 39000 + 3 * j
        transfer(a, a + 1, 12000, 500)
        transfer(a + 1, a + 2, 11900, 2500)
        mark([a + 1], "slow relay")
    rng.shuffle(rows)
    return rows, labels


if __name__ == "__main__":
    rows, labels = generate()
    with (DATA / "transactions.csv").open("w", newline="") as f:
        csv.writer(f, lineterminator="\n").writerows([HEADER, *rows])
    with (DATA / "labels.csv").open("w", newline="") as f:
        csv.writer(f, lineterminator="\n").writerows(
            [["account", "pattern"], *sorted(labels.items())]
        )
