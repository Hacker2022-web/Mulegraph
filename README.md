# MuleGraph V2

**FT-04 · mute-ella** · An interactive 3D simulator for investigating linked payments. Follow money through a network, change the timing of a transfer and see which accounts move up or down the review queue. Every bundled account, transfer and label is synthetic.

[Judge guide PDF](output/pdf/MuleGraph-Judge-Guide.pdf) · [Editable script and Q&A](docs/judges.md) · [Validation](docs/v2.md) · [Case study](docs/case-study.md)

**[₹3.81 crore CBI board](https://mulegraph-delta.vercel.app/?case=cbi)** · [45-second demo and sources](docs/cbi-replay.md) · [Printable A3 board](output/pdf/MuleGraph-CBI-board.pdf) · [Example report](output/pdf/MuleGraph-CBI-report.pdf)

From the main ledger, open **CBI case study → Play 3D replay → Before alert → Next transfer**. The fictional ledger runs through the standard engine. The board distinguishes the public allegations from the invented paths. **Report** generates a four-page PDF or a ZIP containing the full active ledger, scored accounts and retained evidence. The app keeps analyst reviews local.

[Six-slide TechFiesta presentation](presentation/MuleGraph-TechFiesta.pptx) · [Judge presentation with replay and speaker notes](presentation/MuleGraph-Judges.pptx)

![Full ledger and connected evidence](docs/network.png)

## Run locally

Use Node.js 22.12+ with npm, Python 3.11+ and [uv](https://docs.astral.sh/uv/). The first start installs the Python environment from the lockfile. Run these commands from the project root.

```sh
npm ci
npm start
```

Open [the dashboard](http://127.0.0.1:8000) or [API explorer](http://127.0.0.1:8000/docs). The server binds to loopback. Stop with Ctrl+C. The demo needs no API keys or database. To use a different port, run `npm run build` followed by `uv run uvicorn server:app --host 127.0.0.1 --port 8080`.

## Demonstrate V2

Open [the live dashboard](http://127.0.0.1:8000/). Both the main URL and the previous `?demo=flows` link open **ACC-4100** in the same 50,000-transfer ledger. The ledger bar covers all 7,037 accounts. Click a risk band for the relevant list, or open Communities to see every account grouped by community. View limits apply to the foreground graph. The background samples real edges.

1. Choose **Replay linked sequence**. Five contributors pay ₹12,200 each. The hub sends ₹61,000 around a loop, receives ₹60,000 back and splits it into ₹36,000 and ₹24,000. D-00 receives ₹59,400. The full 12-transfer sequence spans 19 minutes. Click **View 12 transfers** for evidence.
2. Exit the replay with ×. Click **Account risk** for the breakdown of 88. Close it and choose **Circular transactions → Delay first transfer → Run simulation**. At +60 minutes, the collection and loop signals disappear. Risk drops to 12. The later split remains. Select **Restore original**.
3. **Test cases** offers 12 shortcuts to real analysis results in the synthetic ledger, including salary, merchant settlement, repeated and slow routes. **Test results** shows the offline evaluation of 100 planted scenarios. Only the bundled ledger with the matching file digest shows those results. Uploaded CSVs receive the same analysis without scenario labels or bookmarks.
4. **Flow cases** searches branch transfer IDs and accounts, with filters for existing flags, additional cases and repeats. For an account that has multiple routes, choose its flow list in the inspector. Flow points do not change account risk. Click the hub ID to inspect, review or export an account. The export from a replay includes that specific sequence.
5. To jump directly to an example use [HUB-01](http://127.0.0.1:8000/?account=HUB-01) or [SALARY-01](http://127.0.0.1:8000/?account=SALARY-01). To test the import path, download [network.csv](data/network.csv) or use **Import CSV → Download sample CSV** and reimport. Use **Restore demo** for the full demo shortcuts.

![Combined replay](docs/flow-demo.png)

## Reproduce the older account benchmark

For these historical scores only, open [the original ledger](http://127.0.0.1:8000/?demo=classic). The same detector can yield different anomaly and propagation values on a different batch.

1. The demo opens at **ACC-1042** with 12,135 transfers across 1,354 accounts. Drag the network to orbit, then use **Reset view**. Choose **Circular transactions** in the inspector to see three transfers in four minutes. On smaller screens, scroll below the player for the inspector.
2. Choose **Replay path**. Follow ₹30,000 from ACC-1042 to ACC-7821, ₹29,500 onward to ACC-3356 and ₹29,000 back to ACC-1042. The orange line marks the path and the bright dot follows the selected payment. Close the path with **×** in the player to return to the surrounding accounts.
3. On the opening payment **TX-012008** at 10:10 UTC, choose **What if**, keep **+60m** and select **Run simulation**. The payment now occurs after the return. The loop drops out of the results, the number of detected returns falls from eight to seven and ACC-1042 moves from 89 to 57. Signed numbers beside IDs show the change in risk points. Choose **10 scores changed** for a comparison across the batch, then **Restore original**. Try **+5m** to see how a different ordering can trigger the collector rule.
4. Open **Account risk** on the original account. Three rules contribute 74 points, the profile anomaly contributes 9 and inbound association contributes 6. Open **Multi-hop layering** to replay five transfers. The **Circular paths** count above the graph opens a list that includes returns involving unflagged accounts.
5. Select a node or press **/** to find an account. Try ACC-30020 for a six-sender collection, ACC-38000 for a legitimate collection that triggered a flag and ACC-39001 for a slow relay the rules missed. Select the community name to browse members. **Accounts** and **Communities** cover the full batch.
6. **Transfer history** lists the most recent 100 events and offers the complete account ledger as CSV. **Review account** saves a disposition and notes. **Reviews** lists those cases. The export button next to **Review account** downloads a JSON file with the selected account, graph, evidence and review. A simulated export also includes the delay, original batch key and every change in score.
7. **Import CSV** analyzes a different ledger. Use the dataset menu to restore the demo. Refreshing the page also opens the demo. Reviews for imported batches are keyed by the exact bytes of the CSV.

## Reading and controlling the simulator

The colors in [palette.css](web/palette.css) apply to the controls and the graph. Graphite `#0B0D10` and warm white `#F3F2EF` keep the controls quiet. Steel `#ABC0CD`, brass `#E7B970` and orange `#FF7042` identify low, medium and high risk. The inspector states the risk band and score in text. Orange on a **link** indicates a highlighted path or selected transfer, independent of either account's risk. Rings identify the account under investigation.

| Action | Control |
| --- | --- |
| Rotate or move the camera | Drag to orbit, Shift-drag or right-drag to pan, wheel or pinch to zoom. The 2D view pans on drag. |
| Navigate with the keyboard | Focus the graph and use arrows to orbit, Shift + arrows to pan, + or − to zoom and Home to reset. Space toggles replay with the graph focused. Escape closes full screen. |
| Change the view | Choose 1–3 hops, toggle 3D or 2D, or open **View settings** to turn labels and distant clusters on or off or rotate in steps. |
| Examine a payment | Select a line to cue the next available payment in that direction. Click the player’s amount or time to open its exact ID, endpoints, amount and UTC timestamp. |
| Listen to payments | Play or replay a path to hear each departure, a stereo sweep following the dot and an arrival chime. Each account has a consistent pitch. Use the speaker beside the speed control to mute or enable sound. Your browser remembers the setting. |
| Control replay | Play, pause, step or scrub. The speed control cycles through 1×, 2×, 4× and 0.5×. Reduced-motion mode advances the selection without moving the marker. |

The graph uses a Three.js perspective camera, 3D positions, curved paths and a canvas renderer. Positions and sizes help separate accounts on screen. They do not estimate distance, volume or probability. The dim background samples actual internal links in up to 28 of the largest communities. It considers up to 48 members per group in ID order and keeps up to three of each member's heaviest links to higher IDs. Select a distant node to see that community's full member list.

**Replay** uses event order. It compresses real time to 1.8 seconds per transfer at 1×. Bar height scales with the square root of the amount. Beyond 140 payments, each bar shows the largest amount in a group of consecutive events. Scrubbing still selects individual payments. The player uses the latest 500 payments between the accounts in view. Arrows aggregate the entire batch in each direction. An isolated signal instead plays its own supporting transfers, including steps outside the current neighborhood. Scores reflect the entire batch throughout playback.

**What if** shifts one timestamp by 1–1,440 whole minutes in a temporary copy. The engine reorders events and recalculates temporal signals, profile features and both rounds of propagation. It reuses the original communities and fitted anomaly detector so changes in row order cannot retrain the model. The comparison lists up to the 100 largest changes. Simulation reviews are saved separately from original reviews. Restore the original before running another experiment. The simulation measures the effect of the timestamp alone. All other transactions stay fixed.

## Data contract

Use a UTF-8 CSV with exactly these five named columns, in any order. [Download the demo ledger](data/network.csv). Input is limited to 100,000 rows and 20,000,000 bytes.

```csv
transaction_id,source,target,amount,timestamp
T1,A,B,30000,2026-11-28T10:10:00Z
T2,B,C,29500,2026-11-28T10:12:00Z
T3,C,A,29000,2026-11-28T10:14:00Z
```

- IDs are case-sensitive, 1–48 ASCII letters, digits, dots, underscores or hyphens, starting with a letter or digit. Use unique transfer IDs, distinct endpoints and globally unique account identifiers. Parallel payments are retained.
- Amounts are positive INR with at most ten whole digits and two fractional digits. Processing uses integer paise. A batch cannot exceed 2⁵³−1 paise.
- Provide ISO 8601 timestamps including a time zone at whole-second precision (1970–2099 UTC). Rows are sorted by UTC time then ID. Equal times cannot form consecutive steps of a trace. No reversal status, customer identity or currency conversion is inferred.
- For programmatic use, POST raw CSV bytes to `/api/analyze`. Use the returned key with `/api/{key}/account?id=A&hops=2` and `/api/{key}/history?id=A`. The built-in ledger key is `network`. GET `/api/demo` returns the live summary. GET `/api/classic` returns the historical benchmark. Invalid rows reject the batch.
- For a timing experiment, POST to `/api/network/delay?transaction=LOOP-12261&minutes=60`. The response contains a temporary key and the full rescored summary. Use this key with the same account and history endpoints. Query the original key to return to the unchanged batch. API and case-export amounts are integer paise, and times are UTC Unix seconds.

## Analysis

[engine.py](engine.py) stores a directed temporal multigraph as account-indexed transfer lists. A second undirected projection sums values across both directions for Louvain community detection with seed 17. Community IDs are local to the batch and never add risk. The node map expands up to three undirected hops, preferring higher-scoring neighbors then larger amounts per parent. It shows up to 18 accounts and their directed internal links.

Path search starts from every transfer. It follows strictly later payments within 30 minutes of the preceding payment and one hour of the start. Each amount must be 85–105% of the previous amount. A path can close at its start but cannot otherwise repeat a node. Search stops at five transfers or after examining 80 candidate continuations per starting transfer. The dashboard reports limited searches. Different transfer sequences can share accounts and are counted separately. The first 500 detected returns are available in the path list.

| Signal | Awarded once per account | Points |
| --- | --- | ---: |
| Circular flow | Participant in a qualifying 2–5 transfer return | 30 |
| Rapid movement | Middle account of an open two-transfer route within 15 minutes | 22 |
| Layering | Intermediate account of an open 3–5 transfer path | 22 |
| Mule pattern | At least four distinct senders in a 30-minute window, total debits 80–110% of credits, and debits strictly after the fourth contributor at least 80% of credits | 42 |
| Profile anomaly | Isolation Forest on event count, distinct counterparties, outgoing count, total value, smaller of inflow and outflow divided by total, and active duration | 0–10 |
| Propagated risk | Two rounds from incoming counterparties using aggregate transferred value | 0–18 |

Collector checks use up to 100 most recent events per window and report accounts subject to that bound. Each matched rule keeps one example, the longest for layering. Rules can overlap. For 32+ accounts the forest uses 80 trees and seed 17. Anomaly points equal rounded −50 × decision function clipped to 0–10. Smaller batches get zero model points.

The base is the sum of rules and anomaly points, capped at 100. Initialize scores to the base. In each synchronous round add to the **original base** the rounded sum of 0.18 × each sender’s previous score × that sender’s inbound amount divided by the larger of total inflow and ₹1,000. Cap the result at 100. Association can reflect earlier or later transactions anywhere in the batch. It does not imply temporal causality or prove the same funds moved. Low is 0–39, medium 40–69 and high 70–100. Scores prioritize review and are not probabilities.

## Reproducible evaluation

The [integrated comparison](data/network-results.json) uses 50 suspicious and 50 legitimate synthetic networks embedded in 50,000 payments. The separate [fixed-budget experiment](data/comparison.json) allows 20 reviews on each of five batches. See [evaluation design and limitations](docs/v2.md) before presenting either number.

### Historical account-level evaluation

[generate.py](generate.py) uses seed 42 to mix local and cross-group traffic, planted chains, collectors and cycles with ordinary collections and deliberately slow relays. [Labels](data/labels.csv) mark selected participants, including intermediaries and collectors, with the planted role. Unlisted accounts are negatives, including incidental senders and recipients. The server never loads the labels. [evaluate.py](evaluate.py) compares both methods at the account level, breaking rank ties by ID.

| Method on 1,354 accounts and 12,135 transfers | True alerts | False alerts | Missed | Precision | Recall | Precision at 20 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Any incoming or outgoing transfer ≥ ₹50,000 | 6 | 107 | 53 | 5.3% | 10.2% | 30% |
| MuleGraph score ≥ 40 | 55 | 3 | 4 | 94.8% | 93.2% | 100% |

The amount threshold is an illustrative baseline. [Full results](data/evaluation.json) list false positives and misses. The detector fits the same synthetic batch it scores. The scenarios reflect the rules, and there is no held-out or bank-data accuracy estimate. Future validation should hold out whole networks and later dates, compare at fixed review budgets and include realistic payroll and settlement hubs.

```sh
uv run pytest -q
npx playwright install chromium --only-shell
npx playwright test
uv run python generate.py
uv run python evaluate.py
uv run python compare.py
uv run python showcase.py
```

Run `showcase.py` after changing the original demo inputs. It regenerates the full ledger, the separate scenario labels and measured results. Restart the local server after regenerating. Browser tests run one at a time because the API implements one analyst session.

## Scope and materials

This single-user local prototype holds one imported batch and one timing experiment in server memory. A new import clears the previous import and experiment. Starting a fresh experiment replaces the previous one. A restart clears both. Browser local storage retains review notes by dataset until site data is cleared. It has no authentication, shared case history, encryption layer or production audit controls. Keep it on loopback and use synthetic or de-identified data only. Escalation only saves a local status. No external action is taken.

- [Luna's research and validation plan](docs/research.md) links primary sources and distinguishes this demo from external systems.
- [Antigravity's engineering review](docs/antigravity.md) proposes counterexamples and additional tests. Its proposed invariants are design considerations. The prototype uses strict timestamps without a ledger sequence, Louvain grouping and batch-level association. It does not implement every proposal.
- Open-source credits include Python, NetworkX, scikit-learn, FastAPI, Uvicorn, React, Vite, Three.js, Geist and IBM Plex Mono via Fontsource, Lucide, pytest and Playwright. Exact dependencies are recorded in the lockfiles.

### Supabase persistence

The FastAPI server runs the graph analysis. Supabase Postgres can keep the latest
validated CSV so account and history requests for its batch key survive a server
restart. The bundled demos work without a database. Simulations can be
recomputed from their original batch and delay parameters.

Apply the migration under `supabase/migrations/` once per project. Deploy
`supabase/functions/mulegraph-batch/index.ts` as the `mulegraph-batch` Edge
Function, replacing `__MULEGRAPH_TOKEN_SHA256__` in the deployed source with the
SHA-256 hex digest of a randomly generated 64-character lowercase hex token.
The function validates this token itself, so deploy with gateway JWT
verification disabled for this function. Keep the raw token out of the
repository and the deployed function source.

Set `SUPABASE_URL` to the project URL and `MULEGRAPH_BATCH_TOKEN` to that token
in the FastAPI process environment. With both variables absent, uploads use
in-memory storage. This is a single-user API. Keep persistent uploads behind
authenticated access, such as a Vercel Preview deployment with Deployment
Protection enabled.

### Vercel deployment

Vercel builds the Vite dashboard and serves the FastAPI app from the same
deployment. The public production deployment uses synthetic data. CSV imports
are available in authenticated previews with Supabase configured. Review notes
remain in the browser. The prototype supports one imported batch at a time.
