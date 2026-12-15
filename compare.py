"""Reproducible V1/V2 comparison on synthetic disjoint networks, one review per network."""

import json
from collections import Counter
from random import Random

from engine import Network, Transfer

SEEDS = (2901, 2902, 2903, 2904, 2905)
POSITIVE = {"loop", "collector", "split", "extended", "unfunded", "slow"}


def fixture(seed):
    rng = Random(seed)
    kinds = (
        ["loop", "collector", "extended", "unfunded", "slow", "settlement", "pool"] * 4
        + ["split", "unrelated"] * 8
        + ["ordinary"] * 36
    )
    rng.shuffle(kinds)
    rows, owner = [], {}
    for group, kind in enumerate(kinds):
        start = 1780000000 + rng.randrange(86400)

        def send(src, dst, amount, minute, group=group, start=start):
            a, b = f"N{group}-{src}", f"N{group}-{dst}"
            owner[a] = owner[b] = group
            rows.append(Transfer(f"T{len(rows)}", a, b, amount, start + 60 * minute))

        value = rng.randint(500000, 5000000)
        if kind == "ordinary":
            for i in range(1, 6):
                send(0, i, rng.randint(10000, value), rng.randint(0, 600))
        elif kind == "loop":
            send(0, 1, value, 0)
            send(1, 2, value * 99 // 100, 3)
            send(2, 0, value * 97 // 100, 8)
        elif kind in {"collector", "pool"}:
            # A benign pooled remittance can resemble a flagged collector.
            for i in range(1, 6):
                send(i, 0, value // 5, i)
            send(0, 6, value * 98 // 100, 10)
        else:
            amounts = [rng.randint(160000, 600000) for _ in range(rng.randint(2, 4))]
            if kind != "unfunded":
                send(0, 1, sum(amounts), 0)
            for j, amount in enumerate(amounts):
                via = 2 + j
                send(1, via, amount, 2 + j)
                if kind == "extended" and j == 0:
                    send(via, 7, amount, 7)
                    via = 7
                dest = 10 + j if kind == "unrelated" else 10
                minute = rng.randint(40, 70) if kind == "slow" else rng.randint(9, 23)
                send(via, dest, amount * rng.randint(91, 100) // 100, minute)
            if kind == "settlement" and rng.randrange(2):
                # A high-volume processor and a small settlement recipient are both possible.
                for j in range(20):
                    send(20 + j, 10, 100000, 60 + j)

    return sorted(rows, key=lambda t: (t.time, t.id)), owner, kinds


def compare():
    totals = Counter()
    metrics = {
        v: {k: Counter() for k in ["top20", "threshold40"]} for v in ("v1", "v2")
    }
    for seed in SEEDS:
        rows, owner, kinds = fixture(seed)
        v1, v2 = Network(rows, detect_flows=False), Network(rows)
        old, new = v1.summary(), v2.summary()
        assert all(new[key] == value for key, value in old.items())
        assert new["flowTotal"] == len(new["flows"])
        positive = {i for i, kind in enumerate(kinds) if kind in POSITIVE}
        splits = {
            i
            for i, kind in enumerate(kinds)
            if kind in {"split", "unfunded", "extended", "slow"}
        }
        totals.update(
            transfers=len(rows),
            accounts=len(owner),
            networks=len(kinds),
            positives=len(positive),
            splits=len(splits),
            new_flow_cases=new["flowTotal"],
        )
        for name, result in [("v1", old), ("v2", new)]:
            scores = Counter()
            for a in result["accounts"]:
                i = owner[a["id"]]
                scores[i] = max(scores[i], a["risk"])
            # Protect existing flags first. For unflagged networks, use the
            # actual flow queue order to fill the remaining review slots.
            flags = {i for i in scores if scores[i] >= 40}
            order = {}
            for j, case in enumerate(result.get("flows", [])):
                i = owner[case["splitter"]]
                order.setdefault(i, j)
                if i not in flags:
                    scores[i] = max(scores[i], case["priority"])
            rank = sorted(
                range(len(kinds)),
                key=lambda i: (i not in flags, -scores[i], order.get(i, len(kinds)), i),
            )
            for key, chosen in [
                ("top20", set(rank[:20])),
                ("threshold40", {i for i in rank if scores[i] >= 40}),
            ]:
                metrics[name][key].update(
                    reviews=len(chosen),
                    tp=len(chosen & positive),
                    fp=len(chosen - positive),
                    fn=len(positive - chosen),
                    splits_found=len(chosen & splits),
                    legacy_found=len((chosen & positive) - splits),
                    false_settlements=sum(kinds[i] == "settlement" for i in chosen),
                )
    for version in metrics.values():
        for result in version.values():
            result["precision"] = round(result["tp"] / result["reviews"], 4)
            result["recall"] = round(result["tp"] / totals["positives"], 4)
    return {"seeds": list(SEEDS), "sample": totals, **metrics}


if __name__ == "__main__":
    print(json.dumps(compare(), indent=2))
