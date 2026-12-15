"""Server-side access to the optional Supabase Edge Function batch store."""

import json
import os
from urllib.error import URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

from fastapi import HTTPException


def request(method, key, payload=None):
    url = os.environ.get("SUPABASE_URL")
    token = os.environ.get("MULEGRAPH_BATCH_TOKEN")
    if not url and not token:
        return None
    if not url or not token or urlsplit(url).scheme != "https":
        raise HTTPException(503, "Supabase storage is misconfigured.")

    endpoint = url.rstrip("/") + "/functions/v1/mulegraph-batch"
    headers = {"Authorization": f"Bearer {token}"}
    if method == "GET":
        endpoint += "?" + urlencode({"batch_key": key})
    else:
        headers.update({"Content-Type": "text/csv; charset=utf-8", "X-Batch-Key": key})
    try:
        with urlopen(Request(endpoint, data=payload, headers=headers, method=method), timeout=20) as response:
            return json.load(response) if method == "GET" else None
    except (URLError, OSError, ValueError) as exc:
        raise HTTPException(503, "Supabase storage is unavailable.") from exc


def save(key, payload):
    request("POST", key, payload)


def load(key):
    rows = request("GET", key)
    return rows[0]["ledger_csv"].encode() if rows else None
