import csv
import json

import pytest
from fastapi.testclient import TestClient

from engine import Network, Transfer, parse
from evaluate import evaluate
from generate import DATA, HEADER
from server import app, demo


def build(*rows):
    return Network(
        sorted(
            [
                Transfer(str(i), a, b, amount * 100, t)
                for i, (a, b, amount, t) in enumerate(rows)
            ],
            key=lambda t: t.time,
        )
    )


def test_input_paise_utc_order_and_parallel_edges():
    batch = parse(
        (
            ",".join(HEADER)
            + "\nt1,A,B,0.01,2026-01-01T00:00:00Z\nt2,A,B,1.2,2026-01-01T01:00:00+05:30"
        ).encode()
    )
    assert [(t.id, t.amount) for t in batch] == [("t2", 120), ("t1", 1)]
    data = Network(batch).detail("A", 1)
    assert data["edges"] == [{"src": "A", "dst": "B", "amount": 121}]
    assert len(data["events"]) == 2


@pytest.mark.parametrize(
    "line",
    [
        "X,A,A,15,2026-01-01T00:00:00Z",
        "X,A,B,0,2026-01-01T00:00:00Z",
        "X,A,B,NaN,2026-01-01T00:00:00Z",
        "X,A,B,20,2026-01-01",
        "X,A,B,20.999,2026-01-01T00:00:00Z",
        "X,A",
        "X,A,B,1,2026-01-01T00:00:00Z\nX,A,B,1,2026-01-01T00:00:00Z",
    ],
)
def test_invalid_rows(line):
    with pytest.raises(ValueError, match="Line"):
        parse((",".join(HEADER) + "\n" + line).encode())


def test_only_strict_time_order_and_similar_values_can_close_cycle():
    def ring(t, amount=990):
        return build(("A", "B", 1000, 60), ("B", "C", amount, t), ("C", "A", 980, 160))

    assert len(ring(80).cycles) == 1
    assert not ring(20).cycles
    assert not ring(60).cycles
    assert not ring(80, 500).cycles
    assert not ring(2000).cycles


def test_layering_rapid_and_late_relay():
    net = build(
        ("A", "B", 10000, 0),
        ("B", "C", 9600, 50),
        ("C", "D", 9500, 700),
        ("D", "E", 9400, 9000),
    )
    assert set(net.signals["B"]) == {"Rapid movement", "Layering"}
    assert len(net.signals["C"]["Layering"]) == 3
    assert not net.signals["D"]
    assert net.risk["B"] >= 40 and net.risk["C"] >= 40
    assert 0 < net.risk["D"] < 40 and 0 < net.risk["E"] < net.risk["D"]
    assert set(net.detail("A", 2)["depth"]) == {"A", "B", "C"}


def test_funnel_requires_four_distinct_senders_before_debit():
    incoming = [(s, "M", 1000, i) for i, s in enumerate("ABCD")]
    assert "Mule pattern" in build(*incoming, ("M", "X", 3950, 10)).signals["M"]
    assert not build(*incoming, ("M", "X", 3950, 3)).signals["M"]
    assert not build(*incoming, ("M", "X", 3950, 1900)).signals["M"]
    assert not build(*incoming[:3], ("A", "M", 1000, 3), ("M", "X", 3950, 10)).signals[
        "M"
    ]


def test_hub_limits_and_dust():
    rows = [("X", "hub", 1000, 0)] + [("hub", str(n), 1, n + 1) for n in range(200)]
    net = build(*rows)
    view = net.detail("hub", 1)
    assert net.limited == 1 and view["truncated"] and len(view["depth"]) == 18
    assert "hub" in net.dense
    assert max(net.risk[str(n)] for n in range(200)) < 40


def test_communities_and_no_cross_component_risk():
    net = build(("A", "B", 1000, 0), ("B", "A", 970, 1), ("X", "Y", 2000, 0))
    assert net.membership["A"] == net.membership["B"] != net.membership["X"]
    assert net.risk["A"] and net.risk["Y"] == 0


def test_demo_metrics_and_example():
    with (DATA / "labels.csv").open() as f:
        labels = {r["account"] for r in csv.DictReader(f)}
    assert evaluate(demo, labels) == json.loads((DATA / "evaluation.json").read_text())
    assert demo.risk["ACC-1042"] == 89
    assert demo.summary()["cycles"] == 8
    assert len(demo.summary()["paths"]) == 8
    assert demo.limited == 0


def test_upload_api_and_download():
    with TestClient(app) as client:
        payload = ",".join(HEADER) + "\nt1,A,B,1,2026-01-01T00:00:00Z"
        response = client.post("/api/analyze", content=payload)
        assert response.status_code == 200
        key = response.json()["key"]
        assert client.post("/api/analyze", content="bad").status_code == 422
        url = "/api/" + key
        assert client.get(url + "/account?id=A").json()["sent"] == 100
        assert client.get(url + "/history?id=A").text.startswith("transaction_id")
        assert client.get(url + "/account?id=C").status_code == 404
        assert client.get(url + "/account?id=A&hops=4").status_code == 422
        assert (
            client.get("/api/sample.csv").content
            == (DATA / "transactions.csv").read_bytes()
        )
