"""Account-level descriptive comparison, independent of the serving path."""

import csv
import json

from engine import Network, parse
from generate import DATA


def evaluate(network, positives):
    def results(rank, threshold):
        ordered = sorted(rank, key=lambda a: (-rank[a], a))
        found = {a for a in ordered if rank[a] >= threshold}
        tp = len(found & positives)
        return {
            "tp": tp,
            "fp": len(found - positives),
            "fn": len(positives - found),
            "precision": round(tp / max(1, len(found)), 4),
            "recall": round(tp / len(positives), 4),
            "precision_at_20": len(set(ordered[:20]) & positives) / 20,
            "false_positives": sorted(found - positives),
            "missed": sorted(positives - found),
        }

    baseline = {
        a: max(e.amount for e in events) for a, events in network.events.items()
    }
    return {
        "transactions": len(network.rows),
        "accounts": len(network.events),
        "positives": len(positives),
        "cycles": sum(network.cycle_days.values()),
        "communities": len(network.communities),
        "graph": results(network.risk, 40),
        "amount": results(baseline, 50_000 * 100),
    }


if __name__ == "__main__":
    net = Network(parse((DATA / "transactions.csv").read_bytes()))
    with (DATA / "labels.csv").open() as f:
        positives = {r["account"] for r in csv.DictReader(f)}
    print(json.dumps(evaluate(net, positives), indent=2))
