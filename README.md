# MuleGraph

**FT-04 · mute-ella** · An interactive 3D simulator for investigating linked payments. Follow money through a network, change the timing of a transfer and see which accounts move up or down the review queue. Every bundled account, transfer and label is synthetic.

[Watch the walkthrough](docs/simulator.mp4) · [Open the presentation](presentation/MuleGraph.pdf) · [Read the research](docs/research.md)

![Network investigation with a highlighted three-account loop](docs/dashboard.png)

## Run locally

Use Node.js 22.12+ with npm, Python 3.11+ and [uv](https://docs.astral.sh/uv/). The first start installs the Python environment from the lockfile. Run these commands from the project root.

```sh
npm ci
npm start
```

Open [the dashboard](http://127.0.0.1:8000) or [API explorer](http://127.0.0.1:8000/docs). The server binds to loopback. Stop with Ctrl+C. The demo needs no API keys or database. To use a different port, run `npm run build` followed by `uv run uvicorn server:app --host 127.0.0.1 --port 8080`.

## Try a case

1. The demo opens at **ACC-1042** with 12,135 transfers across 1,354 accounts. Drag the network to orbit, then use **Reset view**. Choose **Circular transactions** in the inspector to see three transfers in four minutes. On smaller screens, scroll below the player for the inspector.
2. Choose **Replay path**. Follow ₹30,000 from ACC-1042 to ACC-7821, ₹29,500 onward to ACC-3356 and ₹29,000 back to ACC-1042. The orange line marks the path and the bright dot follows the selected payment. Close the path with **×** in the player to return to the surrounding accounts.
3. On the opening payment **TX-012008** at 10:10 UTC, choose **What if**, keep **+60m** and select **Run simulation**. The payment now occurs after the return. The loop drops out of the results, the number of detected returns falls from eight to seven and ACC-1042 moves from 89 to 57. Signed numbers beside IDs show the change in risk points. Choose **10 scores changed** for a comparison across the batch, then **Restore original**. Try **+5m** to see how a different ordering can trigger the collector rule.
4. Open **Risk score** on the original account. Three rules contribute 74 points, the profile anomaly contributes 9 and inbound association contributes 6. Open **Multi-hop layering** to replay five transfers. The **Circular paths** count above the graph opens a list that includes returns involving unflagged accounts.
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

Use a UTF-8 CSV with exactly these five named columns, in any order. [Download the demo ledger](data/transactions.csv). Input is limited to 100,000 rows and 20,000,000 bytes.

```csv
transaction_id,source,target,amount,timestamp
T1,A,B,30000,2026-11-28T10:10:00Z
T2,B,C,29500,2026-11-28T10:12:00Z
T3,C,A,29000,2026-11-28T10:14:00Z
```

- IDs are case-sensitive, 1–48 ASCII letters, digits, dots, underscores or hyphens, starting with a letter or digit. Use unique transfer IDs, distinct endpoints and globally unique account identifiers. Parallel payments are retained.
- Amounts are positive INR with at most ten whole digits and two fractional digits. Processing uses integer paise. A batch cannot exceed 2⁵³−1 paise.
- Provide ISO 8601 timestamps including a time zone at whole-second precision (1970–2099 UTC). Rows are sorted by UTC time then ID. Equal times cannot form consecutive steps of a trace. No reversal status, customer identity or currency conversion is inferred.
- For programmatic use, POST raw CSV bytes to `/api/analyze`. Use the returned key with `/api/{key}/account?id=A&hops=2` and `/api/{key}/history?id=A`. The example batch key is `demo`. Invalid rows reject the batch.
- For a timing experiment, POST to `/api/demo/delay?transaction=TX-012008&minutes=60`. The response contains a temporary key and the full rescored summary. Use this key with the same account and history endpoints. Query the original key to return to the unchanged batch. API and case-export amounts are integer paise, and times are UTC Unix seconds.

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
uv run python -m presentation.benchmark
```

The generator rewrites the two bundled CSVs. Restart the server after regenerating. The timing study runs three fresh processes per size and measures parsing, analysis and summary generation only. It excludes imports, file I/O, upload, serialization and rendering. The slide benchmark used sparse synthetic batches on an Apple M5 with Python 3.11.16. Dense, high-degree data can be slower and hit the search limits.

## Scope and materials

This single-user local prototype holds one imported batch and one timing experiment in server memory. A new import clears the previous import and experiment. Starting a fresh experiment replaces the previous one. A restart clears both. Browser local storage retains review notes by dataset until site data is cleared. It has no authentication, shared case history, encryption layer or production audit controls. Keep it on loopback and use synthetic or de-identified data only. Escalation only saves a local status. No external action is taken.

- [Luna's research and validation plan](docs/research.md) links primary sources and distinguishes this demo from external systems.
- [Antigravity's engineering review](docs/antigravity.md) proposes counterexamples and additional tests. Its proposed invariants are design considerations. The prototype uses strict timestamps without a ledger sequence, Louvain grouping and batch-level association. It does not implement every proposal.
- [Editable slides](presentation/MuleGraph.pptx) and [PDF](presentation/MuleGraph.pdf) use the published TechFiesta template. The team ID is intentionally blank. Verify the registration template before submission.
- Open-source credits include Python, NetworkX, scikit-learn, FastAPI, Uvicorn, React, Vite, Three.js, Geist and IBM Plex Mono via Fontsource, Lucide, pytest and Playwright. Exact dependencies are recorded in the lockfiles.
