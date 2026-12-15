# MuleGraph V2 | Judge’s field guide

## 01 / The one-minute pitch

### Open on ACC-4100

“Five people each send ₹12,200. A few minutes later, ₹61,000 leaves one account, travels through two more and comes back as ₹60,000. It then splits into two payments. By the end, one recipient has received ₹59,400. Which of those individual payments would you have stopped to investigate?”

### Click Replay linked sequence

“We built MuleGraph to answer a different question. Which payments belong in the same investigation? We analysed 50,000 transfers across 7,037 synthetic accounts. This is one connected sequence of 12 transfers. The analyst can see who paid whom, in what order, and exactly why the account was flagged.”

### Click View 12 transfers

“Every step is backed by a transaction ID, amount and timestamp. We can change the timing of one transfer, rerun the analysis and see which evidence survives. The analyst decides what to investigate next.”

### Numbers to remember

- **50,000 transfers · 7,037 accounts · 177 communities** in one synthetic November ledger.
- **32 high · 93 medium · 6,912 low.** There are 125 flagged accounts, 18 detected returns and 62 split-and-merge cases. These counts overlap.
- **88 account points** for ACC-4100. **55 priority points** for its flow. **99%** of the split amount reached D-00. These numbers measure three different things.
- **20 to 40** suspicious cases surfaced out of 50 planted positives. Legitimate cases flagged rose from zero to ten out of 50 controls. Explain both.

### Before you walk on stage

Run `npm start` in the prepared project. Open [the local dashboard](http://127.0.0.1:8000/) and check ACC-4100, 88/100 and 50,000 transfers. Use a wide laptop window at 100% zoom. The speaker toggles sound. Use the browser’s refresh button on the root URL to reset. Reviews persist locally.

## 02 / Three-minute live demonstration

### 0:00–0:25 | Set up the problem

**Point to the ledger bar.** “We’re team mute-ella. A collector, a return loop and a split payment can look like unrelated transfers. We help an investigator connect them. This ledger contains 50,000 payments. The 18 accounts in the foreground are a local view. The engine analysed the entire file.”

### 0:25–0:50 | Show scale and risk

**Click Communities, then Simulator.** “Each dot stands for one account. We group accounts using the amount they exchange. The groups help us explore. Membership alone adds no points. On the simulator, orange nodes are high risk, brass is medium and steel is low. An orange arrow highlights a payment under inspection.”

### 0:50–1:25 | Tell the story while it plays

**Click Replay linked sequence.** “At 09:00 UTC five senders start paying ₹12,200 each into ACC-4100. At 09:06 it sends ₹61,000. Two more transfers bring ₹60,000 back by 09:10. It sends ₹36,000 and ₹24,000 down separate branches. D-00 receives ₹35,640 and ₹23,760 by 09:19. That is seven minutes from the first split and nineteen from the first payment.”

**Click View 12 transfers, then Close.** “The returning payment connects the loop to the split. The difference of ₹600 on the branches is unexplained. The graph cannot establish the identity of the money.”

### 1:25–2:00 | Change one fact

**Click the linked sequence’s ×, then Account risk.** “Collection adds 42 points, the loop adds 30, unusual behaviour adds nine and incoming network exposure adds seven. That totals 88.”

**Close → Circular transactions → Delay first transfer → Run simulation.** “I moved only LOOP-12261 by an hour. The return now precedes the supposed opening debit. The collection also falls outside its window. Risk falls from 88 to 12. The later split survives.” **Click Restore original.**

### 2:00–2:30 | Give a counterexample

**Test cases → Ordinary salary.** “This ₹95,000 credit is larger than the loop payment. This account scores nine because we see no matching rapid sequence.” **Test cases → Split without account flags → Replay split and merge.** “HUB-01 scores four. V2 still connects both branches into a case.”

### 2:30–3:00 | Close with the evidence

**Test cases → Test results.** “We found 40 of 50 planted suspicious networks, up from 20. We also flagged ten legitimate settlements and missed ten slow networks. The value is an explainable investigation lead. We would verify account ownership and payment purpose before taking action.”

## 03 / The technical approach

### How does a CSV become an investigation?

**Input.** React sends a raw UTF-8 CSV to FastAPI. Python validates transaction ID, source, target, positive INR amount and timezone-aware timestamp. IDs must be unique per payment. It rejects self-transfers, malformed values and missing timezones. Amounts become integer paise. Times become UTC seconds.

**Graph.** Accounts are nodes. Each payment is a directed edge retaining ID, amount and time. Parallel payments stay separate. The engine sorts by time and ID, then indexes outgoing transfers per sender. Binary search finds the first strictly later payment. Equal timestamps cannot create a causal step.

**Community detection.** NetworkX runs Louvain with seed 17 on an undirected projection. Edge weight is total exchanged value in both directions. It groups strongly connected neighbourhoods by optimising modularity. The original directed ledger still drives payment tracing.

### What do the detectors look for?

- **Collection, +42.** At least four distinct contributors in 30 minutes. Subsequent debits must forward at least 80% of incoming value. Total outflow must be within 80–110% of inflow. This is a possible mule pattern.
- **Rapid movement, +22.** The intermediary forwards 85–105% of a credit within 15 minutes.
- **Layering, +22.** At least three chronological transfers. A path allows up to five payments, at most 30 minutes between steps and an hour overall. Each step retains 85–105% of the preceding amount.
- **Circular return, +30.** Under the same path conditions, a route comes back to its starting account. A refund could produce this shape. Each rule contributes at most once per account.

### What does V2 add?

It treats payments as the units of a second, implicit graph. A recipient can become the next sender. A bounded breadth-first search groups two to four branches that start together at one sender, use distinct internal accounts and reach one recipient within 30 minutes of the first departure.

Each branch has two or three payments. Each step retains 85–105% and the last payment must be 90–105% of the first. Count only first and final legs in the totals. A matching earlier credit is optional. The linked replay joins a recorded return and collection only when they share exact transfer IDs with the next stage.

### How does the interface work?

React and Vite serve the controls. Three.js handles camera projection and curves. Canvas draws the scene. Web Audio follows replay progress. The interface supports inspection, a temporary delay, local notes, CSV history and JSON case export. Replay compresses time to 1.8 seconds per transfer at 1×.

## 04 / Defending the evidence

### Is 88 the chance that the customer committed fraud?

No. It is a review score capped at 100. Below 40 is low, 40–69 is medium and 70 or above is high. An account with 59 points is medium risk. The older benchmark also used 59 as the number of labelled positive accounts. Neither number is system accuracy.

### What does the machine learning actually do?

Isolation Forest compares six features within the batch. They are transaction count, distinct neighbours, outgoing count, gross volume, smaller of inflow and outflow divided by gross volume, and activity duration. With at least 32 accounts it fits 80 trees with seed 17. A negative decision score is multiplied by −50, rounded and clipped to 0–10 points. No fraud labels enter the fit.

### How does risk propagate?

Start with rule and anomaly points. In each of two synchronous rounds, add 18% of the weighted upstream score to that base. A sender’s weight is its payments divided by the larger of total inbound value and ₹1,000. Cap at 100. The floor limits the influence of tiny payments. This is association across the batch, and a large legitimate sender can affect the result.

### Why is the flow priority different?

A matching route starts at 40. Add 15 for a recent matching credit, 10 for repeated endpoint pairs and subtract 15 for a destination with at least 20 credits. ACC-4100’s flow has 40 + 15 = 55. The analyst sees this separately because inflating everyone’s account score would obscure which evidence belongs to which account.

### What is the fairest comparison?

**Live test, 100 planted networks.** V1 counts a case if any branch member reaches 40. V2 also accepts an exact branch-ID match with priority at least 40. V1 yields 20 true alerts, zero false alerts and 30 misses. V2 yields 40 true alerts, ten false alerts and ten misses. V2 has 80% precision and 80% recall on these deliberate scenarios. Review volume rises from 20 to 50. These figures exclude unlabelled background activity.

**Separate fixed-budget test.** Five batches of 80 synthetic networks each allow 20 reviews per batch. V1 finds 69 true cases in 100 reviews and V2 finds 74. Both keep all 40 loops and collectors. The evaluator knows the synthetic groupings to deduplicate reviews. The live dashboard does not have this oracle. The figures measure prioritisation on this generator, without real-bank validation.

## 05 / Questions judges may ask

### Why not just flag large payments?

A large salary can be ordinary. A modest collection can be followed by a fast return and a split. Compare SALARY-01 with ACC-4100. Timing, direction and relationships give the analyst evidence that an amount threshold misses.

### What is original here?

We integrate interpretable account rules, unsupervised profiling, local risk propagation, disjoint route matching and a timing experiment in one review workflow. We do not claim invention of Louvain or Isolation Forest. The transaction-successor idea draws on [Tariq and Hassani, section 4](https://arxiv.org/abs/2309.13662). We use our own bounded matching rules and have not implemented the full distributed paper or FlowScope.

### Why not use a graph neural network or Neo4j?

We lack representative confirmed outcomes for training and evaluation. A bounded graph search shows a judge the actual transfers behind an alert. An in-memory index is enough for this batch. A persistent graph store could help with long-lived cases. A learned model would need a fair comparison at a fixed review budget on later, independent data.

### Is the demonstration hardcoded?

The examples are bookmarks into a generated CSV. Download the sample through Import CSV and reimport it. The server recomputes the accounts and routes without the test labels. The test shortcut disappears on imports. Changing a payment time changes the result. The browser tests exercise an unseen four-transfer network too.

### Why not draw every transfer in 3D at once?

All accounts are scored. The main graph shows up to 18 accounts within one to three hops. The distant backdrop samples community edges. The Communities screen shows the full demo’s account dots. The player uses at most 500 recent local payments. A selected signal uses its own evidence even outside the current neighbourhood.

### Will this scale to banks in real time?

That is unproven. This is a local batch MVP with a 100,000-row and 20 MB input cap. Sorting costs O(n log n). Indexing is linear. Search has explicit limits. Louvain, model fitting, output and data density also affect latency. We tested the 50,000-row import end to end. A production design would need incremental windows, late-event handling, durable storage and measured load tests.

### What could this miss or get wrong?

Long delays, more branches, incomplete bank coverage, mixed balances and crowded hubs can break paths. Payroll, refunds and merchant settlements can look suspicious. We expose search limits, preserve evidence, require human review and would validate by customer type before deployment.

## 06 / Backup cases and difficult questions

### What should I open if a judge asks for another case?

- **ACC-1042 · 88** — circular payments and five-hop layering. Open each risk signal to see the path.
- **ACC-30020 · 52** — six contributors and a large debit. **ACC-30011 · 47** — multi-hop layering.
- **HUB-01 · 4** — no branch account is flagged. ₹18,000 and ₹12,000 converge as ₹29,700. **HUB-02 · 5** — three branches, one longer than the others.
- **S-30 · 3** — two matching routes two days apart. **SALARY-01 · 9** — regular spending after a large credit.
- **S-50 · 4** — legitimate settlement with a flow alert. **ACC-38000 · 49** — a legitimate pooled collection with an account flag.
- **S-40 · 4** — slow transfers escape the window. **S-80 · 4** — equal timestamps cannot establish direction in time.

### Does propagation punish innocent neighbours?

It can increase review priority through association. It has a bounded contribution. The score breakdown separates it from direct signals. A low-risk participant in a flagged flow may be an innocent recipient. We cannot establish intent.

### Why did the loop disappear but the split survive?

Delaying the opening debit changes causal order. The later branch payments still share a sender and destination within their own time window. We freeze the original projection, communities and fitted forest, recompute time features and rules, then rerun propagation. It is a sensitivity test, not a prediction of how people would react.

### What happens after an alert?

Choose Review account, record an alternative explanation, save and export the case. The JSON includes evidence, the selected account and the review. Review status stays in this browser. No accounts are frozen and no reports are filed. The local server holds one upload and one scenario. Use synthetic data only for the pitch.

### Is there a real-world example?

India’s [Directorate of Enforcement annual report, page 57](https://enforcementdirectorate.gov.in/media/5y2bfhhj/annual_report_24-25.pdf#page=57) describes an alleged ₹27.90 crore kickback involving three companies paying one intermediary. It illustrates convergence. The initial split and all demo transfers are invented. We did not process investigative bank records.

### What would you do next?

I would test later dates and unseen networks with independently adjudicated outcomes, compare false alerts at fixed staffing levels and measure analyst time per case. Before handling sensitive data we would need identity controls, encryption, audit logs, retention rules and a reviewed deployment environment.
