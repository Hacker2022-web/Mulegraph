import { Buffer } from "node:buffer"
import { createHash, timingSafeEqual } from "node:crypto"

// Replace with the SHA-256 digest of the Preview runtime token during deployment.
const expected = Buffer.from("__MULEGRAPH_TOKEN_SHA256__", "hex")
const table = "/rest/v1/mulegraph_active_batch"
const keyPattern = /^[0-9a-f]{64}$/

Deno.serve(async (req) => {
  const token = req.headers.get("Authorization")?.match(/^Bearer ([0-9a-f]{64})$/)?.[1]
  if (!token || expected.length !== 32 ||
      !timingSafeEqual(createHash("sha256").update(token).digest(), expected)) {
    return new Response(null, { status: 401 })
  }

  const project = Deno.env.get("SUPABASE_URL")
  const apiKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
  if (!project || !apiKey) return new Response(null, { status: 503 })

  const endpoint = new URL(table, project)
  const headers = new Headers({ apikey: apiKey, Authorization: "Bearer " + apiKey })
  let body: string | undefined
  if (req.method === "GET") {
    const key = new URL(req.url).searchParams.get("batch_key")
    if (!key || !keyPattern.test(key)) return new Response(null, { status: 400 })
    endpoint.searchParams.set("batch_key", "eq." + key)
    endpoint.searchParams.set("select", "ledger_csv")
  } else if (req.method === "POST") {
    const key = req.headers.get("X-Batch-Key")
    if (!key || !keyPattern.test(key)) return new Response(null, { status: 400 })
    const csv = await req.text()
    const size = new TextEncoder().encode(csv).length
    if (!size || size > 20_000_000) return new Response(null, { status: 413 })
    headers.set("Content-Type", "application/json")
    headers.set("Prefer", "resolution=merge-duplicates,return=minimal")
    body = JSON.stringify({
      singleton: true,
      batch_key: key,
      ledger_csv: csv,
      uploaded_at: new Date().toISOString(),
    })
  } else {
    return new Response(null, { status: 405, headers: { Allow: "GET, POST" } })
  }

  try {
    const result = await fetch(endpoint, { method: req.method, headers, body })
    if (!result.ok) return new Response(null, { status: 503 })
    if (req.method === "POST") return new Response(null, { status: 204 })
    return new Response(result.body, {
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    })
  } catch {
    return new Response(null, { status: 503 })
  }
})
