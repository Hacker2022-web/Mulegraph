# Technical Review: Failure Modes in an Explainable Transaction-Network Investigation MVP

**Scope & Epistemic Framing.** This document reviews engineering failure modes for an explainable transaction-network investigation MVP built around four primitives: (1) directed temporal edges, (2) bounded $k$-hop tracing, (3) community detection, and (4) damped risk propagation. All analysis is restricted to graph algorithms, data structures, scoring semantics, and synthetic benchmarking—no legal or policy claims are made.

To keep claims falsifiable:
- **Verified Literature Claims** cite only primary sources checked directly for this review (listed in §7).
- **Original Analysis** labels failure-mode syntheses, counterexamples, and architectural invariants derived analytically for this MVP design.
- **Suggested Acceptance Tests** specify deterministic synthetic fixtures and pass/fail invariants without fabricated runtime numbers or unmeasured performance promises.

---

## 1. System Primitives Under Review

Consider an investigation graph $G = (V, E)$ where each directed transfer event $e = (u, v, t, \text{seq}, a)$ moves amount $a > 0$ from $u$ to $v$ at timestamp $t$ with tie-breaking ledger sequence $\text{seq}$:
1. **Directed temporal edges:** Causality-constrained adjacency $(u \to v)$ ordered by $(t, \text{seq})$.
2. **Bounded multi-hop tracing:** Enumerating or summarizing paths of length $\le k$ from seed nodes $S \subset V$.
3. **Community detection:** Partitioning $V$ (e.g., modularity-based Louvain/Leiden) to group tightly interacting accounts.
4. **Damped risk propagation:** Iterative or walk-based diffusion from seed risk vector $r^{(0)}$ with damping factor $\alpha \in (0, 1)$, e.g., Personalized PageRank (PPR) / label-style propagation.

---

## 2. Misleading Correlations

### 2.1 Non-Time-Respecting Paths & Tie-Order Inversion
* **Basis:** **Verified Literature** (Kempe et al., 2002; Holme & Saramäki, 2012) establishes that reachability in temporal graphs is neither symmetric nor transitive: a static path $u \to w \to v$ does not imply $u$ can reach $v$ unless edge timestamps along the walk are non-decreasing. **Original Analysis:** In ledger/transaction MVPs, two additional bugs arise: (a) projecting a multigraph into a static weighted graph before $k$-hop tracing, and (b) using coarse timestamps (e.g., second-level Unix timestamps) without a monotonic intra-timestamp sequence key $\text{seq}$, which makes $t_1 = t_2$ ambiguous.
* **Counterexample (Time-Reversed & Same-Second Inversion):**
  - *Time-reversed:* $e_1 = (A, B, t=100, \text{seq}=1, \$500)$, $e_2 = (B, C, t=40, \text{seq}=1, \$500)$. Static projection yields $A \to B \to C$, falsely correlating $C$ with seed $A$ even though $B \to C$ occurred 60 time units before $A \to B$.
  - *Same-timestamp:* $e_1 = (B, C, t=100, \text{seq}=1, \$500)$ settles before $e_2 = (A, B, t=100, \text{seq}=2, \$500)$. Checking only $t_{\text{next}} \ge t_{\text{prev}}$ admits the non-causal path $A \to B \to C$.

### 2.2 Community Co-Membership Treated as Causal Evidence
* **Basis:** **Verified Literature** proves two structural failure modes in modularity-based clustering:
  1. *Resolution limit* (Fortunato & Barthélemy, 2007): modularity optimization merges distinct small cliques/clusters into larger communities once the cluster size falls below a scale tied to total graph weight/edges $\sqrt{2m}$.
  2. *Disconnected communities* (Traag et al., 2019): Louvain can produce communities whose induced subgraph is internally disconnected when an intermediate bridge node moves to another community in a later iteration.
* **Original Analysis:** If the MVP uses `community_id(u) == community_id(S)` as a risk multiplier or surfaces "belongs to flagged cluster $C_i$" as an explanation, unrelated accounts absorbed via resolution-limit merging or disconnected Louvain fragments inherit correlation without any causal transfer path.
* **Counterexample (Resolution-Limit Absorption):**
  - Construct a 4-node ring $R$ (nodes $r_1..r_4$, internal edges weight $10$) connected by a single $\$5$ edge $(r_4, m_1)$ to a 30-node dense merchant cluster $M$ (internal edges weight $10$). Adding $M$ into a graph with enough background edges pushes modularity to merge $R$ and $M$, correlating all 30 nodes in $M$ with seed $r_1$ despite zero outbound transfers from $r_1$ to $m_2..m_{30}$.

### 2.3 Cycle & Ping-Pong Inflation
* **Basis:** **Original Analysis.** Standard damped random walks and unweighted walk-counting accumulate mass across repeated cycles ($A \to B \to A \to B \dots$). In transaction networks, round-trip transfers or split-and-recombine loops (diamond DAGs) inflate effective path counts and propagation mass beyond the actual value conserved along the subgraph.
* **Counterexample (Ping-Pong Amplification):**
  - $A$ sends $\$10$ to $B$ and $B$ returns $\$10$ to $A$ across 20 alternating timestamps ($t = 1..20$), followed by a single transfer $B \to C$ of $\$10$ at $t = 21$. Total net economic exposure leaving $\{A, B\}$ is $\$10$, yet an edge-count-weighted or unpruned-walk propagator treats $\{A, B\}$ as having $\$200$ of bidirectional activity, distorting both $B$'s centrality and $C$'s inherited risk relative to a clean direct transfer $A \to B \to C$ of $\$10$.

---

## 3. False Positives

### 3.1 Supernode Bleed vs. Hub Dilution
* **Basis:** **Verified Literature** (Page et al., 1999) notes that standard PageRank distributes node rank uniformly across out-links ($1 / d_{\text{out}}$), causing high-out-degree nodes to dilute outgoing weight while absorbing rank from many incoming links. **Original Analysis:** In transaction graphs, high-degree hubs (clearing accounts, payment processors, exchanges, payroll accounts) create a twin failure mode:
  1. *Undirected or unnormalized bleed:* Propagating risk without degree/flow partitioning leaks seed risk from a hub into thousands of benign downstream recipients.
  2. *Out-degree dilution ($1 / d_{\text{out}}$):* Dividing hub risk by $d_{\text{out}} = 10^4$ suppresses genuine pass-through chains ($S \to H \to T$) to $O(10^{-4})$, creating false negatives when an actor routes through a hub, while raising $\alpha$ to compensate causes mass false positives across unrelated hub counterparties.
* **Counterexample (Bipartite Hub Mixing):**
  - Hub $H$ receives $\$1{,}000$ from seed $S$ at $t=10$, and $\$1{,}000$ each from $999$ benign senders $B_1..B_{999}$ at $t=1..9$. At $t=11..1010$, $H$ pays $\$1{,}000$ each to $1{,}000$ benign recipients $R_1..R_{1000}$. Without flow/balance attribution (e.g., FIFO/LIFO/pro-rata temporal slice attribution), any global propagation assigns identical non-zero risk to all $1{,}000$ recipients $R_i$ (false positives) or zero risk to all of them (dilution).

### 3.2 Amount-Blind Topology & Dusting Attacks
* **Basis:** **Original Analysis.** If transition weights $w(u, v)$ ignore transfer magnitude $a$ (e.g., unweighted adjacency or normalized counts), an adversary or noisy system emitting tiny transfers ("dust") triggers the same topological reachability and risk diffusion as high-value transfers. Similarly, hop-only damping $\alpha^k$ without a temporal decay factor $\exp(-\Delta t / \tau)$ equates a 3-hop burst over 10 seconds with 3 hops spread over 2 years.
* **Counterexample (Dusting False-Positive Fan-Out):**
  - Seed $S$ sends $\$0.01$ to 500 unrelated public addresses $U_1..U_{500}$ at $t=50$. An unweighted damped propagator gives each $U_i$ the same propagated risk share from $S$ as if $S$ had transferred $\$50{,}000$ to a single accomplice $X$.

### 3.3 Unfaithful Explanations (Score-vs-Path Divergence)
* **Basis:** **Original Analysis.** An "explainable" MVP commonly computes risk via iterative fixed-point propagation (summing over infinitely many walks of all lengths, modulated by $\alpha^k$) while generating explanations via a *separate* mechanism—such as top-$m$ shortest temporal paths or community labels. Because the scorer and explainer optimize different objectives, the rendered explanation can misrepresent what actually drove the score.
* **Counterexample (Many-Weak-Paths Divergence):**
  - Seed $S$ connects to target $T$ via one direct 2-hop path $S \to P \to T$ carrying $\$5$ (contributing $0.02$ to $T$'s score), and simultaneously via 150 distinct length-4 paths through a dense cluster $C$ that collectively contribute $0.68$ to $T$'s total score of $0.70$. A shortest-path explainer surfaces only $S \to P \to T$, hiding the cluster effect and prompting an incorrect investigation or threshold tweak.

---

## 4. Scaling & Synthetic Benchmark Failure Modes

### 4.1 $k$-Hop Neighborhood Explosion on Hubs
* **Basis:** **Original Analysis.** Bounded $k$-hop tracing is often assumed cheap because $k$ is small ($k \in \{3, 4, 5\}$). In heavy-tailed transaction networks containing supernodes of degree $D$, a breadth-first traversal starting from or passing through one hub at hop $1$ touches $O(D)$ nodes at hop 2 and up to $O(D \cdot \bar{d}^{k-2})$ edges by hop $k$, exhausting memory or request latency budgets on a single query.
* **Counterexample (Single-Hub 3-Hop Blowup):**
  - Graph has $10{,}000$ accounts; seed $S$ sends one transfer to hub $H$ ($d_{\text{out}} = 5{,}000$), and each neighbor of $H$ has $d_{\text{out}} = 20$. A naive 3-hop trace from $S$ expands $1 \to 5{,}000 \to 100{,}000$ edges on a modest 10k-node fixture; at $D = 10^5$, hop-3 expansion hits $O(10^6\text{–}10^7)$ edge inspections for one seed.

### 4.2 Multigraph Multiplicity & Full-Graph Re-Computation
* **Basis:** **Original Analysis.** Storing unaggregated event edges in adjacency lists without `(src, dst)` temporal indexing causes path enumeration between a pair $(u, v)$ with $m$ repeated transfers to branch $m$ times per hop ($O(m^k)$ paths across repeated pairs). Furthermore, running full-graph community detection or global matrix propagation on every ingested batch scales at least as $O(|V| + |E|)$ per update rather than proportional to the affected neighborhood.
* **Counterexample (Micro-Transfer Multiplicity):**
  - Two accounts $A, B$ exchange $10{,}000$ micro-transfers, and $B, C$ exchange $10{,}000$ micro-transfers. Naive edge-level 2-hop path enumeration between $A$ and $C$ produces up to $10{,}000^2 = 10^8$ time-ordered edge pairs $(e_1, e_2)$ (or $\approx 5 \times 10^7$ if uniformly interleaved) for a single 2-hop $(A, B, C)$ node triple.

### 4.3 Synthetic Benchmark Blind Spots
* **Basis:** **Original Analysis.** Synthetic test suites generated via Erdős–Rényi $G(n, p)$ or static Barabási–Albert graphs with uniform random timestamps under-predict both false positives and traversal cost:
  - Uniform timestamps across a wide window $[0, T]$ make time-respecting $k$-hop paths artificially rare (only $1/k!$ of static $k$-hop paths remain monotonically ordered on i.i.d. timestamps), masking supernode fan-out explosion that occurs when transfers arrive in correlated temporal bursts.
  - Absence of multi-edge multiplicity and hub-mediated bipartite clearing patterns hides both multigraph branching and hub bleed.

---

## 5. Concrete Acceptance Tests on Synthetic Transfers

Each test below defines a minimal synthetic fixture, execution step, and deterministic pass/fail assertion. Thresholds ($\epsilon, \tau_{\text{fp}}, \theta_{\text{dust}}, \gamma, B_{\text{exp}}$) are configuration parameters to be fixed by the MVP specification.

| ID | Target Failure Mode | Synthetic Fixture | Expected Pass/Fail Assertion |
| :--- | :--- | :--- | :--- |
| **AT-01** | Time-reversal causality (§2.1) | $S \xrightarrow{\$100,\; t=100,\; \text{seq}=1} B \xrightarrow{\$100,\; t=40,\; \text{seq}=1} C$ | **PASS iff** $C$ is unreachable from $S$ in temporal $k$-hop trace and $\text{risk}(C) = 0$. |
| **AT-02** | Same-timestamp ledger order (§2.1) | $B \xrightarrow{\$100,\; t=100,\; \text{seq}=1} C$, then $S \xrightarrow{\$100,\; t=100,\; \text{seq}=2} B$ | **PASS iff** trace enforces strict lexicographic order $(t_2, \text{seq}_2) > (t_1, \text{seq}_1)$ and excludes $S \to B \to C$. |
| **AT-03** | Community resolution / bleed (§2.2) | Clique $R$ ($4$ nodes, seed $S \in R$) bridged by one $\$5$ edge $(r_4, m_1)$ to clique $M$ ($30$ nodes), plus $M$ has $0$ paths from $r_4$ to $m_2..m_{30}$ | **PASS iff** $\text{risk}(m_2..m_{30}) = 0$ (co-membership in merged cluster never injects risk without a valid causal path) and all returned communities are internally connected. |
| **AT-04** | Ping-pong cycle inflation (§2.3) | Graph $G_1$: $S \leftrightarrow B$ ($20$ transfers of $\$10$, $t=1..20$) then $B \to C$ ($\$10, t=21$). Graph $G_2$: $S \to B$ ($\$10, t=20$) then $B \to C$ ($\$10, t=21$). | **PASS iff** $\text{risk}_{G_1}(C) \le (1 + \epsilon)\,\text{risk}_{G_2}(C)$ (ping-pong cycling between $S, B$ does not multiply downstream risk on $C$ by $20\times$). |
| **AT-05** | Hub bleed & dilution isolation (§3.1) | Hub $H$ receives $\$1\text{k}$ from $S$ ($t=10$) and $\$1\text{k}$ from each of $999$ benign senders ($t=1..9$); $H$ pays $\$1\text{k}$ to $1{,}000$ recipients $R_1..R_{1000}$ ($t=11..1010$). | **PASS iff** (a) high-degree hub is flagged as a mixing/bridge boundary rather than blindly propagating equal taint, and (b) mean risk across $R_1..R_{1000}$ stays below noise ceiling $\tau_{\text{fp}}$ while hub node $H$ retains explainable inflow attribution from $S$. |
| **AT-06** | Dusting & temporal decay (§3.2) | $S \xrightarrow{\$0.01,\; t=100} D_1..D_{500}$ vs. $S \xrightarrow{\$50{,}000,\; t=100} X$, plus old link $S \xrightarrow{\$50{,}000,\; t=0} Y$ ($t_{\text{now}} = 1000$). | **PASS iff** $\text{risk}(D_i) \le \theta_{\text{dust}} \ll \text{risk}(X)$ (below alert threshold) and $\text{risk}(Y) < \text{risk}(X)$ under temporal decay. |
| **AT-07** | Explanation faithfulness (§3.3) | $S$ reaches $T$ via 1 direct 2-hop path (weight $0.02$) and 150 length-4 paths through cluster $C$ (combined contribution $0.68$). | **PASS iff** the returned explanation's summed path/subgraph attributions cover at least $\gamma \cdot \text{risk}(T)$ (e.g., $\gamma \ge 0.80$)—either surfacing cluster $C$'s aggregate contribution or refusing to claim the single 2-hop path explains the score. |
| **AT-08** | Hub expansion & multigraph scaling (§4.1–4.3) | Fixture $F_1$: $S \to H$ with $d_{\text{out}}(H) = 5{,}000$, bursty $\Delta t \le 60\text{s}$. Fixture $F_2$: $A \to B \to C$ with $m \in \{1, 10^2, 10^4\}$ micro-transfers per pair. | **PASS iff** (a) $k$-hop query on $F_1$ enforces a hard expansion/fan-out budget $B_{\text{exp}}$ and returns a truncated-frontier indicator rather than OOM/timeout; (b) $F_2$ aggregates parallel edges into time-indexed intervals so visited-state count grows as $O(1)$ or $O(\log m)$ per hop rather than $O(m^2)$. |

---

## 6. Design Invariants Checklist (Original Engineering Summary)

| Failure Mode | Required Engineering Invariant |
| :--- | :--- |
| Time-reversal & tie inversion | Enforce strict lexicographic order $(t_{i+1}, \text{seq}_{i+1}) > (t_i, \text{seq}_i)$ during traversal and propagation; never collapse temporal edges into a static graph prior to tracing. |
| Community false correlation | Use Leiden (guarantees connected communities; Traag et al., 2019) for exploratory grouping only; forbid `community_id` from contributing risk without an explicit causal path. |
| Cycle & ping-pong inflation | Cap per-edge/per-pair mass by net flow or simple-path/time-respecting walk rules; bound self/2-cycle feedback. |
| Supernode bleed & dilution | Detect degree/volume hubs explicitly; apply amount-weighted and time-decayed transitions with bounded fan-out rather than uniform $1/d_{\text{out}}$ dilution or unattenuated bleed. |
| Unfaithful explanations | Compute risk scores from the same bounded causal subgraph/path decomposition used to render explanations, or assert mass-coverage $\sum \text{explained} / \text{score} \ge \gamma$. |
| Synthetic scaling blind spots | Benchmark on bursty temporal multi-graphs with hubs and repeated pairs; compress parallel $(u, v)$ edges into time-indexed summaries and enforce explicit per-query expansion budgets. |

---

## 7. Verified Primary Sources

1. **Kempe, D., Kleinberg, J., & Kumar, A. (2002).** Connectivity and inference problems for temporal networks. *Journal of Computer and System Sciences*, 64(4), 820–842. DOI: `10.1006/jcss.2002.1829` (Conference version: *STOC 2000*, DOI: `10.1145/335305.335364`).
2. **Holme, P., & Saramäki, J. (2012).** Temporal networks. *Physics Reports*, 519(3), 97–125. DOI: `10.1016/j.physrep.2012.03.001`.
3. **Fortunato, S., & Barthélemy, M. (2007).** Resolution limit in community detection. *Proceedings of the National Academy of Sciences (PNAS)*, 104(1), 36–41. DOI: `10.1073/pnas.0605965104`.
4. **Traag, V. A., Waltman, L., & van Eck, N. J. (2019).** From Louvain to Leiden: guaranteeing well-connected communities. *Scientific Reports*, 9, 5233. DOI: `10.1038/s41598-019-41695-z`.
5. **Page, L., Brin, S., Motwani, R., & Winograd, T. (1999).** *The PageRank Citation Ranking: Bringing Order to the Web.* Stanford InfoLab Technical Report SIDL-WP-1999-0120.
