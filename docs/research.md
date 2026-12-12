# MuleGraph research brief

12 December 2026 · TechFiesta FT-04 · Evidence and validation plan

**Question for the demo** — Can an analyst explain why a group of transfers deserves review when none of the individual amounts looks exceptional? Start with one account, follow the ordered transfers and check for a plausible alternative explanation. Treat all scores as review priorities. A payment path alone cannot establish intent, ownership or the identity of funds moving through a mixed balance.

## Why this matters in India

- **Scale of information sharing.** India’s Ministry of Home Affairs reported that the Indian Cyber Crime Coordination Centre’s Suspect Registry had shared details of **32.08 lakh Layer 1 mule accounts** with participating entities by 30 June 2026. The figure counts account records shared. It cannot establish the number of unique offenders, the fraction of all bank accounts involved or how many cases this prototype could detect. [Lok Sabha written reply, 11 August 2026](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2297626)
- **Existing bank capability.** The Reserve Bank Innovation Hub developed MuleHunter.ai to identify possible mule accounts. The RBI reports that **26 banks** had implemented it by 31 March 2026. The system uses behavioural and transaction features to score accounts. Banks decide what to do after further checks. [RBI Annual Report 2024–25, VI.54](https://www.rbi.org.in/scripts/AnnualReportPublications.aspx?Id=1436) and [2025–26, VI.57](https://www.rbi.org.in/Scripts/AnnualReportPublications.aspx?Id=1466)
- **Practical opportunity.** Test whether showing the transfers behind an alert helps analysts reconstruct a case faster than reading a table. Compare completion time and correct path identification on equivalent blind cases. MuleGraph has no assumed access to bank or registry data. No comparative test against MuleHunter.ai has been performed.

## What network analysis adds

The [BIS Innovation Hub’s Project Aurora](https://www.bis.org/publications/project-aurora-power-data-technology-and-collaboration-combat-money-laundering-across-institutions-and-borders) compared separate and collaborative monitoring of synthetic payments. Its 2023 proof of concept found advantages to combining information to detect laundering networks. A practical test here is to remove one institution’s edges from a known chain and measure which routes disappear.

[Blanuša et al., ACM ICAIF 2024, Table 5](https://arxiv.org/html/2402.08593v2) tested how much graph features contributed to **transaction** classification. In one synthetic AML HI Small experiment with LightGBM and batches of 128, minority-class F1 was 21.30% with basic features, 50.85% after adding fan-in and fan-out, and 54.66% after also adding multi-hop patterns. These are the paper’s results. Its learned models, target and dataset differ from MuleGraph’s account review task.

| Lead | Evidence to inspect | Plausible alternative or limitation |
| --- | --- | --- |
| Possible mule or rapid pass-through | Distinct senders, time to the next debit and fraction of incoming value sent onward | A merchant can collect and settle payments in a burst. |
| Layering | Ordered hops, amount changes, intermediate accounts and elapsed time | A supplier chain can move similar sums on the same day. |
| Circular movement | Return to the starting account in timestamp order, with a transaction ID for each hop | Refunds and reversals can close a loop. A loop on a static graph may run backwards in time. |
| Unusual community or hub | Internal links, bridges, repeated counterparties and comparison with similar accounts | Payroll and marketplaces also create hubs. A community can contain unrelated customers. |
| Propagated risk | The original signal, the linking transfer and the contribution from each neighbour | An innocent payer may be a victim. Review direct evidence separately from association. |

**Illustrative test, independent of the bundled data.** Suppose A pays B ₹9,800 at 10:00, B pays C ₹9,700 at 10:04 and C pays A ₹9,600 at 10:09. An amount-only rule at ₹10,000 misses all three. The ordered graph reveals a nine-minute return path. Move B’s payment to 09:50 and keep the other times fixed. The same three arrows remain, but following the arrows in increasing time order can no longer complete the cycle. The ₹10,000 threshold is fictional.

## Choosing test data

Use the bundled synthetic transfers to demonstrate cases and reproduce errors. Keep labels in the evaluation step. Injected patterns can make matching rules look unusually effective. Two independent options for follow-up testing are listed below. Neither is a source of measured results for this MVP.

| Source | Useful for | Integration considerations |
| --- | --- | --- |
| [IBM AMLSim](https://github.com/IBM/AMLSim) | Generating controlled graphs and known scenarios. The repository lists Apache-2.0 for its code. | The documented setup uses Python 3.7, NetworkX 1.11 and Java 8. Isolate it from the application. The [1K schema](https://raw.githubusercontent.com/IBM/AMLSim/master/paramFiles/1K/schema.json) supplies `tran_id`, `orig_acct`, `bene_acct`, `base_amt` and `tran_timestamp`. Exclude `is_sar` and `alert_id` from features. The [converter](https://github.com/IBM/AMLSim/blob/master/scripts/convert_logs.py#L346-L376) uses integer day offsets, so the standard output cannot validate minute-scale movement. |
| [IBM AML-Data](https://github.com/IBM/AML-Data) | A separate simulator’s synthetic CSVs with laundering labels per transaction. Useful for larger tests. | IBM lists CDLA-Sharing-1.0 for the data and Apache-2.0 for the repository. Check [distribution terms](https://spdx.org/licenses/CDLA-Sharing-1.0.html) before repackaging. Preserve bank and account identifiers together, resolve currency and time units, and define any account-level label explicitly. A tagged transaction does not identify which endpoint acted as a mule. |

## Validation plan

1. **Define the target before scoring.** Count each account once per evaluation period. For planted data, list the roles designated positive and keep incidental counterparties separate. For bank data, distinguish reviewed negatives, confirmed cases and unresolved alerts.
2. **Separate tuning and evaluation.** Freeze thresholds and weights after development. Generate an unseen set with fresh account IDs, dates, random seeds and pattern variations. Keep a whole injected network together. For historical replay, compute each feature using only transfers visible at the review time. Report any overlap between development and evaluation accounts.
3. **Match the review budget.** Rank the same accounts using an amount-only baseline, direct graph evidence and the full score with propagation. Report true positives, false positives and missed positives, precision (correct alerts divided by alerts), recall (detected positives divided by positives) and precision among the first K reviewed accounts. Set K in advance. Also count distinct planted networks reached so one large ring cannot inflate apparent coverage.
4. **Check hard cases.** Include legitimate refunds, payroll, merchant settlements and high-degree intermediaries. Vary timestamp resolution and missing links. Check each highlighted path against its source rows, including repeated transfers between the same accounts. Report search limits, runtime and peak memory as volumes grow.
5. **Validate with people before deployment.** Compare table and graph review with analysts on blinded scenarios. Collect disagreements, time spent and any unjustified escalation of innocent neighbours. A live pilot would need approved access, data minimisation, retention and access controls, audit trails and independent review of adverse decisions.

## Submission notes

The [official problem listing](https://techfiesta.pict.edu/problem-statements) identifies FT-04 as **AI-Based Detection of Money-Mule & Layered Transaction Networks** and lists seven capabilities. The supplied request defines the implementation scope. The earlier handoff offered optional ideas.

The [event guidelines](https://techfiesta.pict.edu/guidelines) specify a ten-minute online presentation and five minutes for questions. They require credit for core open-source components in both the submission and PPT. The public template link carries a 2026 filename. The [FAQ](https://techfiesta.pict.edu/faqs) says the team lead receives the prescribed format at registration, so check that version before submitting.
