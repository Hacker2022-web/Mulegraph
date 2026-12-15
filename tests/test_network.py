import json
from dataclasses import replace

from fastapi.testclient import TestClient

from engine import Network
from generate import DATA
from server import app, demo
from showcase import LEDGER, audit, generate_network


def test_full_demo_regenerates_and_reports_only_measured_outcomes():
    rows, cases = generate_network()
    assert len(rows) == 50000 and len(cases) == 100
    assert cases == json.loads((DATA / "network-labels.json").read_text())
    assert {r[0] for r in rows} == {t.id for t in demo.rows}
    results = audit(LEDGER.read_bytes(), cases)
    assert results == json.loads((DATA / "network-results.json").read_text())
    assert results["riskBands"] == {"High": 32, "Medium": 93, "Low": 6912}
    assert {k: v["v2"] for k, v in results["checks"].items()} == {
        "combined": 10,
        "split": 10,
        "multi-hop": 10,
        "repeated": 10,
        "slow": 0,
        "settlement": 10,
        "different sinks": 0,
        "mismatch": 0,
        "tied": 0,
        "reversed": 0,
    }
    assert demo.flows["flowLimited"] == demo.limited == len(demo.dense) == 0


def test_full_csv_roundtrip_without_demo_labels():
    with TestClient(app) as client:
        original = client.get("/api/demo").json()
        payload = client.get("/api/sample.csv").content
        real = client.post("/api/analyze", content=payload).json()
        assert "audit" not in real
        assert real["key"] == original["audit"]["sha256"]
        assert original["count"] == 50000 and original["flowTotal"] == 62
        for key in ["accounts", "flows", "cycles", "context", "series"]:
            assert real[key] == original[key]


def test_linked_signal_requires_the_same_transfers():
    flow = next(f for f in demo.flows["flows"] if f["splitter"] == "ACC-4100")
    path = flow["leadIn"] + flow["path"]
    assert len(path) == len({t["id"] for t in path}) == 12
    assert [t["time"] for t in path] == sorted(t["time"] for t in path)
    assert path[5]["id"] == demo.signals["ACC-4100"]["Mule pattern"][-1].id
    assert flow["funding"] == demo.signals["ACC-4100"]["Circular flow"][-1].id
    assert demo.risk["ACC-4100"] == 88 and demo.risk["SALARY-01"] == 9
    assert all("leadIn" not in f for f in demo.flows["flows"] if not f["funding"])
    # Break the loop, keeping the later split intact.
    rows = [
        replace(t, time=t.time + 3600) if t.id == path[5]["id"] else t
        for t in demo.rows
    ]
    changed = Network(sorted(rows, key=lambda t: (t.time, t.id)), timing_baseline=demo)
    match = next(f for f in changed.flows["flows"] if f["splitter"] == "ACC-4100")
    assert "leadIn" not in match and changed.risk["ACC-4100"] == 12
    assert match["branches"] == flow["branches"]
