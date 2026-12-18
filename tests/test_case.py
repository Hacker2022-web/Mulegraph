import csv
import json
from io import BytesIO, StringIO
from itertools import pairwise
from zipfile import ZipFile

from fastapi.testclient import TestClient

import cbi_case
import server
from engine import Network, parse

client = TestClient(server.app)


def test_guided_excerpt_uses_the_actual_first_matching_window():
    payload = client.get("/api/cbi").json()
    study = payload["caseStudy"]
    rows = parse(client.get("/api/cbi.csv").content)
    assert len(rows) == payload["count"] == 2340
    assert len(payload["accounts"]) == 2341
    assert study["received"] == 38_100_000 * 100
    assert (study["payers"], study["relays"], study["downstream"]) == (72, 108, 2160)
    assert [t.id for t in rows[:24]] == [t["id"] for t in study["path"]]
    assert all(t.time < u.time for t, u in pairwise(rows))
    assert not (payload["dense"] or payload["limited"] or payload["flowLimited"])
    assert payload["cycles"] == payload["flowTotal"] == 0
    assert study["trigger"] == "SIM-0014"
    hub = study["hub"]
    assert "Mule pattern" not in Network(rows[:13]).signals[hub]
    assert Network(rows[:14]).signals[hub]["Mule pattern"] == rows[:14]
    assert (study["credit"], study["debit"], study["minutes"]) == (
        317500000,
        283100000,
        13,
    )
    net = Network(rows)
    assert (
        {s for s in study["signals"]}
        == set(net.signals[hub])
        == {
            "Mule pattern",
            "Layering",
            "Rapid movement",
        }
    )
    assert study["risk"] == net.risk[hub] == 98
    assert [t.id for t in net.signals[hub]["Layering"]] == [
        "SIM-0001",
        "SIM-0013",
        "SIM-0022",
    ]
    assert max(a["risk"] for a in payload["accounts"]) == study["risk"]


def test_board_and_report_cover_same_ledger_and_preserve_full_evidence():
    board = client.get("/api/cbi/board.pdf")
    assert board.status_code == 200 and board.content.startswith(b"%PDF")
    pdf = client.get("/api/cbi/report.pdf?id=COL-01")
    assert pdf.headers["content-type"] == "application/pdf"
    assert "no-store" in pdf.headers["cache-control"]
    assert pdf.content.count(b"/Type /Page\n") == 4
    result = client.get("/api/cbi/report.zip?id=COL-01")
    with ZipFile(BytesIO(result.content)) as z:
        assert z.testzip() is None
        assert z.read("investigation.pdf").startswith(b"%PDF")
        assert parse(z.read("transactions.csv")) == cbi_case.network().rows
        accounts = list(csv.DictReader(StringIO(z.read("accounts.csv").decode())))
        assert len(accounts) == 2341 and accounts[0]["risk"] == "98"
        assert accounts[0]["received_paise"] == "3810000000"
        details = json.loads(z.read("evidence.json"))
        assert details["signals"]["COL-01"]["Mule pattern"][-1] == "SIM-0014"
    assert client.get("/api/cbi/report.pdf?id=unknown").status_code == 404
    assert client.get("/api/cbi/report.exe?id=COL-01").status_code == 404


def test_report_uses_the_selected_simulated_batch_and_preserves_the_original():
    response = client.get("/api/delay-cbi-SIM-0014-60/report.zip?id=COL-01")
    with ZipFile(BytesIO(response.content)) as z:
        manifest = json.loads(z.read("evidence.json"))
        assert manifest["delay"] == {"transaction": "SIM-0014", "minutes": 60}
        assert manifest["signals"]["COL-01"]["Mule pattern"][-1] == "SIM-0015"
    assert cbi_case.study()["trigger"] == "SIM-0014"


def test_single_transfer_pdf_and_import_round_trip(monkeypatch):
    tx, a, b = ("W" * 48, "B" * 48, "Y" * 48)
    key = "a" * 64
    rows = parse(
        (
            f"transaction_id,source,target,amount,timestamp\n{tx},{a},{b},0.01,2025-12-25T17:00:00Z"
        ).encode()
    )
    monkeypatch.setitem(server.uploaded, key, Network(rows))
    response = client.get(f"/api/{key}/report.zip?id={a}")
    with ZipFile(BytesIO(response.content)) as z:
        assert parse(z.read("transactions.csv")) == rows
        assert json.loads(z.read("evidence.json"))["signals"] == {}
        assert z.read("investigation.pdf").count(b"/Type /Page\n") == 4
