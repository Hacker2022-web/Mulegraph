"""Single-user API with an optional Supabase store for the latest upload."""

import csv
import hashlib
import json
import os
import re
from dataclasses import replace
from io import StringIO
from operator import attrgetter
from pathlib import Path
from threading import Lock

from fastapi import FastAPI, HTTPException, Query, Request, Response
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool

import batch_store
import cbi_case
from engine import Network, parse
from generate import DATA

app = FastAPI(title="MuleGraph")
ledger = (DATA / "network.csv").read_bytes()
demo = Network(parse(ledger))
classic = Network(parse((DATA / "transactions.csv").read_bytes()))
samples = {"demo": demo, "network": demo, "flows": demo, "classic": classic}
audit = json.loads((DATA / "network-results.json").read_text())
uploaded = {}
scenario = {}
busy = Lock()
public_demo = os.environ.get("VERCEL_ENV") == "production"
delay_key = re.compile(
    r"delay-(demo|network|flows|classic|cbi|[0-9a-f]{64})-"
    r"([A-Za-z0-9][A-Za-z0-9_.-]{0,47})-([1-9][0-9]{0,3})"
)


def batch(key):
    if key == "cbi":
        return cbi_case.network()
    network = samples.get(key) or uploaded.get(key) or scenario.get(key)
    if network is None and (match := delay_key.fullmatch(key)):
        baseline_key, transaction, minutes = match.groups()
        if int(minutes) <= 1440:
            return simulate(batch(baseline_key), transaction, int(minutes))
    if network is None and not public_demo and re.fullmatch(r"[0-9a-f]{64}", key):
        payload = batch_store.load(key)
        if payload is not None:
            return Network(parse(payload))
    if network is None:
        raise HTTPException(
            404, "Batch expired. Reimport the CSV or switch to the demo."
        )
    return network


@app.get("/api/demo")
@app.get("/api/flows")
def sample():
    result = {"key": "network", "demo_only": public_demo, **demo.summary()}
    if hashlib.sha256(ledger).hexdigest() == audit["sha256"]:
        result["audit"] = audit
    return result


@app.get("/api/classic")
def original():
    return {"key": "classic", "demo_only": public_demo, **classic.summary()}


@app.get("/api/cbi")
def cbi():
    return {
        "key": "cbi",
        "demo_only": public_demo,
        "caseStudy": cbi_case.study(),
        **cbi_case.network().summary(),
    }


@app.get("/api/cbi.csv")
def cbi_download():
    return Response(
        cbi_case.ledger(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="cbi-synthetic.csv"'},
    )


@app.get("/api/cbi/board.pdf")
def case_board():
    from reports import board_pdf

    return Response(
        board_pdf(),
        media_type="application/pdf",
        headers={
            "Content-Disposition": 'attachment; filename="MuleGraph-CBI-board.pdf"'
        },
    )


@app.get("/api/{key}/report.{format}")
def investigation_report(key: str, format: str, id: str):
    if format not in ("pdf", "zip"):
        raise HTTPException(404, "Unknown report format.")
    network = batch(key)
    if id not in network.events:
        raise HTTPException(404, "Unknown account.")
    from reports import build_report

    delay = delay_key.fullmatch(key)
    baseline, tx, minutes = delay.groups() if delay else (key, None, None)
    kind = {"classic": "classic", "network": "network", "cbi": "cbi"}.get(
        baseline, "upload"
    )
    payload = build_report(network, id, kind, tx, minutes, format == "zip")
    suffix = "-simulation" if delay else ""
    return Response(
        payload,
        media_type="application/" + format,
        headers={
            "Content-Disposition": f'attachment; filename="MuleGraph-{kind}-{id}{suffix}.{format}"',
            "Cache-Control": "private, no-store",
        },
    )


@app.get("/api/sample.csv")
def download():
    return Response(ledger, media_type="text/csv")


def analyze(payload):
    try:
        network = Network(parse(payload))
    except (ValueError, csv.Error) as exc:
        raise HTTPException(422, str(exc)) from exc
    key = hashlib.sha256(payload).hexdigest()
    batch_store.save(key, payload)
    scenario.clear()
    uploaded.clear()
    uploaded[key] = network
    return {"key": key, **network.summary()}


@app.post("/api/analyze")
async def upload(request: Request):
    if public_demo:
        raise HTTPException(403, "CSV imports are available in the private preview.")
    if not busy.acquire(blocking=False):
        raise HTTPException(409, "An analysis is running. Retry after it finishes.")
    try:
        data = bytearray()
        async for chunk in request.stream():
            if len(data) + len(chunk) > 20_000_000:
                raise HTTPException(413, "CSV exceeds 20 MB.")
            data.extend(chunk)
        return await run_in_threadpool(analyze, bytes(data))
    finally:
        busy.release()


def simulate(baseline, transaction, minutes):
    rows = list(baseline.rows)
    for i, t in enumerate(rows):
        if t.id == transaction:
            rows[i] = replace(t, time=t.time + minutes * 60)
            break
    else:
        raise HTTPException(404, "Unknown transaction.")
    return Network(sorted(rows, key=attrgetter("time", "id")), timing_baseline=baseline)


@app.post("/api/{key}/delay")
def delay(key: str, transaction: str, minutes: int = Query(ge=1, le=1440)):
    """Rescore a copy. One hypothetical batch can be active at a time."""
    if not busy.acquire(blocking=False):
        raise HTTPException(409, "An analysis is running. Retry after it finishes.")
    try:
        if delay_key.fullmatch(key):
            raise HTTPException(
                409, "Restore the original batch before changing it again."
            )
        simulation = simulate(batch(key), transaction, minutes)
        identifier = f"delay-{key}-{transaction}-{minutes}"
        scenario.clear()
        scenario[identifier] = simulation
        return {"key": identifier, "demo_only": public_demo, **simulation.summary()}
    finally:
        busy.release()


@app.get("/api/{key}/account")
def account(key: str, id: str, hops: int = Query(2, ge=1, le=3)):
    network = batch(key)
    if id not in network.events:
        raise HTTPException(404, "Unknown account.")
    return network.detail(id, hops)


@app.get("/api/{key}/history")
def history(key: str, id: str):
    network = batch(key)
    if id not in network.events:
        raise HTTPException(404, "Unknown account.")
    buf = StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        ["transaction_id", "source", "target", "amount_paise", "unix_seconds"]
    )
    for t in network.events[id]:
        writer.writerow([t.id, t.src, t.dst, t.amount, t.time])
    return Response(buf.getvalue(), media_type="text/csv")


app.mount(
    "/",
    StaticFiles(directory=Path(__file__).parent / "dist", html=True, check_dir=False),
)
