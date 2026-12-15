# Three companies, one recipient

**What would a single payment hide?** A transfer described as a loan tells an analyst little about where the lender obtained the money. Following the incoming payments can reveal several routes into the same account.

## What investigators reported

India’s Directorate of Enforcement (ED) investigated an alleged **₹27.90 crore** kickback for planning permission. Its case diagram cites a police report describing payments from **three companies in the same group** to one intermediary. According to the ED, that intermediary passed the money to another company as an unsecured loan. The ED also questioned whether the three senders’ financial statements supported payments of that size. [ED Annual Report 2024–25, case study 3, p. 57](https://enforcementdirectorate.gov.in/media/5y2bfhhj/annual_report_24-25.pdf#page=57)

**What remains unknown.** The report describes allegations and investigative findings. It gives no final verdict, transaction ledger, exact times, amounts per branch or evidence that one initial payment split into three. The diagram shows where the routes met. The split in the demo is a hypothetical way to test how those routes might have started.

**A separate mule-account investigation.** In Chennai, a senior citizen reported losing ₹33 lakh after callers threatened her with a “digital arrest.” The ED described suspected mule accounts and subsequent cash withdrawals. Its [27 January 2025 release](https://enforcementdirectorate.gov.in/media/press-release-documents/ba9801eb-c76c-422e-bc34-1de2076e49d5_Press%20Release-Digital%20Arrest%20Scam%20Case%20-%2027012025%201.pdf) announced two arrests. [The annual report, p. 51](https://enforcementdirectorate.gov.in/media/5y2bfhhj/annual_report_24-25.pdf#page=51), describes the complaint. Neither source specifies how the onward transfers connected.

## Replay the synthetic example

Choose **Test cases → Split without account flags → Replay split and merge**. The [demo ledger](../data/network.csv) uses invented accounts, amounts, timestamps and links. Its two branches make the common destination easy to follow. Neither investigation supplied bank records.

| Step | What to point out |
| --- | --- |
| Initial transfer | `SRC-01` sends ₹30,000 to `HUB-01`. |
| Split | `HUB-01` sends ₹18,000 to `VIA-01` and ₹12,000 to `VIA-02`. |
| Merge | The two branches deliver ₹29,700 in total to `END-01`, or 99% of the opening amount. |

The ₹300 difference remains unexplained. The graph cannot prove that the same money moved through each account. An analyst would check the payment purpose, ownership links and supporting records. A legitimate settlement arrangement could also produce this shape.

## 30-second script

> The payment was described as a loan. India’s Enforcement Directorate says three companies had funded the same intermediary in an alleged kickback case. Our replay uses fictional data. Watch thirty thousand rupees split into eighteen thousand and twelve thousand. Follow both routes. They reach the same account, carrying ninety-nine percent of the original amount. That gives an analyst a specific question. Why did these payments take two routes to one destination?
