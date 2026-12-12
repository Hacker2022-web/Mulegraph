"""Reproduce slide 4 with 'uv run python -m presentation.benchmark' from the repo root."""

import csv
import json
from io import StringIO
from multiprocessing import get_context
from statistics import median
from time import perf_counter


def trial(background):
    from engine import Network, parse
    from generate import DATA, HEADER, generate

    if background == 12_000:
        payload = (DATA / "transactions.csv").read_bytes()
    else:
        rows, _ = generate(seed=42, background=background, groups=background // 500)
        with StringIO() as buffer:
            csv.writer(buffer).writerows([HEADER, *rows])
            payload = buffer.getvalue().encode()
        del rows

    start = perf_counter()
    network = Network(parse(payload))
    summary = network.summary()
    elapsed = perf_counter() - start
    return summary["count"], len(summary["accounts"]), summary["limited"], elapsed


if __name__ == "__main__":
    # One fresh process per trial. Time excludes imports, data generation and file I/O.
    sizes = [12_000, 49_500, 99_500]
    with get_context("spawn").Pool(processes=1, maxtasksperchild=1) as pool:
        results = pool.map(trial, sizes * 3, chunksize=1)
    for i in range(len(sizes)):
        trials = results[i::len(sizes)]
        rows, accounts, limited, _ = trials[0]
        times = [r[-1] for r in trials]
        print(json.dumps({
            "rows": rows, "accounts": accounts, "limited_searches": limited,
            "seconds": [round(t, 4) for t in times],
            "median_seconds": round(median(times), 4),
        }))
