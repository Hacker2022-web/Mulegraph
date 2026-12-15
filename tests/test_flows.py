import json
from dataclasses import replace

import pytest
from fastapi.testclient import TestClient

from compare import compare
from engine import Network, Transfer, parse
from generate import DATA
from server import app


def diamond(offset=0, prefix=""):
    return [
        Transfer(prefix + str(i), a, b, amount, t + offset)
        for i, (a, b, amount, t) in enumerate(
            [
                ("A", "B", 10000, 0),
                ("A", "C", 5000, 0),
                ("B", "D", 9000, 10),
                ("C", "D", 5250, 1800),
            ]
        )
    ]


def test_preserves_v1_and_groups_every_branch_in_time_order():
    rows = parse((DATA / "flows.csv").read_bytes())
    old = Network(rows, detect_flows=False)
    new = Network(rows)
    result = new.summary()
    assert {
        k: v for k, v in result.items() if not k.startswith("flow")
    } == old.summary()
    assert all(old.detail(a, 2) == new.detail(a, 2) for a in old.order)
    first, second = result["flows"]
    assert not first["accountFlagged"] and second["accountFlagged"]
    assert (first["sent"], first["received"], first["duration"]) == (
        3000000,
        2970000,
        420,
    )
    assert first["funding"] == "F-100"
    assert first["branches"] == [["F-101", "F-103"], ["F-102", "F-104"]]
    assert [t["id"] for t in first["path"]] == [f"F-{i}" for i in range(100, 105)]
    assert [len(b) for b in second["branches"]] == [2, 3, 2]
    assert second["sent"] == 1500000 and second["received"] == 1460000
    assert second["funding"] is None


@pytest.mark.parametrize(
    "i,change",
    [
        (2, {"time": 0}),
        (2, {"time": -1}),
        (3, {"time": 1801}),
        (2, {"amount": 8999}),
        (3, {"amount": 5251}),
        (3, {"dst": "E"}),
        (1, {"dst": "B"}),
        (1, {"src": "X"}),
    ],
)
def test_rejects_ties_reversals_unrelated_values_and_non_converging_branches(i, change):
    rows = diamond()
    rows[i] = replace(rows[i], **change)
    assert Network(sorted(rows, key=lambda t: (t.time, t.id))).flows["flowTotal"] == 0


def test_simultaneous_splits_recurrence_and_no_duplicate_payments():
    result = Network(diamond() + diamond(7200, "b")).flows
    assert result["flowTotal"] == 2
    assert all(f["occurrences"] == 2 and f["priority"] == 50 for f in result["flows"])
    assert len({t["id"] for f in result["flows"] for t in f["path"]}) == 8


def test_high_volume_sink_and_search_caps():
    rows = diamond() + [
        Transfer("P" + str(i), str(i), "D", 10000, 2000 + i) for i in range(20)
    ]
    (case,) = Network(rows).flows["flows"]
    assert case["busySink"] and case["priority"] == 25
    noisy = rows + [Transfer("N" + str(i), "B", str(i), 100, 1) for i in range(45)]
    assert Network(sorted(noisy, key=lambda t: (t.time, t.id))).flows["flowLimited"] > 0


def test_replay_api_import_and_what_if():
    client = TestClient(app)
    example = Network(parse((DATA / "flows.csv").read_bytes())).summary()
    upload = client.post(
        "/api/analyze", content=(DATA / "flows.csv").read_bytes()
    ).json()
    assert example["flows"] == upload["flows"]
    changed = client.post(
        f"/api/{upload['key']}/delay?transaction=F-104&minutes=60"
    ).json()
    assert changed["flowTotal"] == 1
    assert changed["flows"][0]["splitter"] == "HUB-02"
    assert Network(parse((DATA / "flows.csv").read_bytes())).summary() == example


def test_reproducible_review_budget():
    result = compare()
    assert result == json.loads((DATA / "comparison.json").read_text())
    before, after = result["v1"]["top20"], result["v2"]["top20"]
    assert before["reviews"] == after["reviews"]
    assert before["legacy_found"] == after["legacy_found"]
    assert before["tp"] < after["tp"]
