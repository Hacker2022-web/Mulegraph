import csv
import json

import pytest
from fastapi.testclient import TestClient

from engine import Network, Transfer, parse
from evaluate import evaluate
from generate import DATA, HEADER
from server import app
from server import classic as demo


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
            == (DATA / "network.csv").read_bytes()
        )


def test_replay_preserves_direction_order_and_parallel_payments():
    net = build(
        ("A", "B", 12, 22), ("A", "B", 19, 12), ("B", "C", 19, 34), ("C", "D", 6, 45)
    )
    info = net.detail("A", 2)
    assert info["timelineTotal"] == 3
    assert [(t["src"], t["dst"], t["amount"]) for t in info["timeline"]] == [
        ("A", "B", 1900),
        ("A", "B", 1200),
        ("B", "C", 1900),
    ]
    assert info["edges"][0]["amount"] == 3100


def test_replay_caps_only_the_displayed_sequence():
    net = build(*[("M", "N", 1, i) for i in range(560)])
    info = net.detail("M", 1)
    assert info["timelineTotal"] == 560
    assert len(info["timeline"]) == 500
    assert info["timeline"][0]["time"] == 60
    assert info["edges"][0]["amount"] == 56000


def test_distant_links_are_real_and_within_one_community():
    links = demo.context_links()
    assert 0 < len(links) <= 28 * 48 * 3
    for a, b in links:
        assert demo.graph.has_edge(a, b)
        assert demo.membership[a] == demo.membership[b]


def test_delay_rescores_a_copy_and_keeps_the_base_batch():
    with TestClient(app) as client:
        before = client.get("/api/classic/account?id=ACC-1042").json()
        path = "/api/classic/delay?transaction=TX-012008"
        for minutes in [0, 1441]:
            assert client.post(f"{path}&minutes={minutes}").status_code == 422
        assert (
            client.post("/api/classic/delay?transaction=missing&minutes=5").status_code
            == 404
        )
        result = client.post(f"{path}&minutes=60")
        assert result.status_code == 200
        changed = result.json()
        assert changed["cycles"] == 7
        selected = next(a for a in changed["accounts"] if a["id"] == "ACC-1042")
        assert selected["risk"] == 57 and "Circular flow" not in selected["signals"]
        key = changed["key"]
        after = client.get(f"/api/{key}/account?id=ACC-1042").json()

        def timestamps(detail):
            return {t["id"]: t["time"] for t in detail["timeline"]}

        times = timestamps(before)
        times["TX-012008"] += 3600
        assert timestamps(after) == times
        assert before == client.get("/api/classic/account?id=ACC-1042").json()
        assert (
            client.post(f"/api/{key}/delay?transaction=TX-012008&minutes=5").status_code
            == 409
        )


def test_delay_does_not_shuffle_unrelated_communities_or_scores():
    # Reordering the very first event changes the first-seen order of the accounts.
    # Holding the fitted model fixed should leave every disconnected pair alone.
    rows = [f"T{i},A{i},B{i},{i + 1},2026-01-01T00:{i:02d}:00Z" for i in range(48)]
    with TestClient(app) as client:
        payload = "\n".join([",".join(HEADER), *rows])
        original = client.post("/api/analyze", content=payload).json()
        changed = client.post(
            "/api/" + original["key"] + "/delay?transaction=T0&minutes=120"
        ).json()
        assert original["accounts"] == changed["accounts"]
        assert changed["end"] > original["end"]
