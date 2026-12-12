"""Local single-user API. One uploaded batch is held in memory alongside the demo."""

import csv
import hashlib
from io import StringIO
from pathlib import Path
from threading import Lock

from fastapi import FastAPI, HTTPException, Query, Request, Response
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool

from engine import Network, parse
from generate import DATA

app = FastAPI(title="MuleGraph")
demo = Network(parse((DATA / "transactions.csv").read_bytes()))
uploaded = {}
busy = Lock()


def batch(key):
    network = demo if key == "demo" else uploaded.get(key)
    if network is None:
        raise HTTPException(
            404, "Batch expired. Reimport the CSV or switch to the demo."
        )
    return network


@app.get("/api/demo")
def sample():
    return demo.summary()


@app.get("/api/sample.csv")
def download():
    return Response((DATA / "transactions.csv").read_bytes(), media_type="text/csv")


def analyze(payload):
    try:
        network = Network(parse(payload))
    except (ValueError, csv.Error) as exc:
        raise HTTPException(422, str(exc)) from exc
    key = hashlib.sha256(payload).hexdigest()
    uploaded.clear()
    uploaded[key] = network
    return {"key": key, **network.summary()}


@app.post("/api/analyze")
async def upload(request: Request):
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
