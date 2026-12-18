# The ₹3.81 crore case | Live demo guide

[Open the case board](https://mulegraph-delta.vercel.app/?case=cbi) · [Start the synthetic replay](https://mulegraph-delta.vercel.app/?case=cbi#replay) · [Print the A3 board](../output/pdf/MuleGraph-CBI-board.pdf) · [Sample investigation report](../output/pdf/MuleGraph-CBI-report.pdf)

## What the CBI published

The CBI alleged that on 2 July 2025 a suspected mule account received ₹3.81 crore from cyber fraud victims. Investigators described more than 100 accounts in the first layer and thousands in later layers. The announcement described an ongoing investigation. It supplied no transaction ledger or verdict. [CBI via PIB Mumbai, 27 July 2025, release 2149124](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2149124&lang=2&reg=48)

For national context, the Home Ministry recorded over ₹55,050 crore reported through financial fraud complaints on the national cybercrime portal in 2021–25. That amount covers all financial fraud complaints on the portal, including cases unrelated to mule accounts. [Ministry of Home Affairs via PIB, 21 July 2026, release 2287039](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2287039&lang=1&reg=3)

## A 45-second walkthrough

1. **CBI case study**. “Investigators described one account receiving ₹3.81 crore in a day. Following that money led to more than a hundred accounts and then thousands. We built a fictional ledger at that scale to test what our detector would see.”
2. **Play 3D replay → Collection**. “Our detector read 2,340 transfers across 2,341 accounts. Here are the first 24. Six payers have sent ₹31.75 lakh to one collector.”
3. **Before alert → Next transfer**. “Seven payments have moved 79.5% onward. Now watch this ₹3.06 lakh debit. At minute 13 the amount forwarded reaches 89.2%, crossing the 80% threshold.”
4. **Three hops**. “This path connects P-01 to COL-01, R-007 and D-0007. The amount and timing fit the rule. We still need the payment purpose and the account owners.”
5. **Report → Download PDF**. “The full-batch score is 98 out of 100. It sets review priority. The report records the exact transfer IDs behind the alert, so a second analyst can check the finding.”

## Questions to expect

**Which details did we invent?** All identifiers, sender counts, routes, timestamps and individual payments. The 72 payers, one collector, 108 relays and 2,160 downstream accounts are generated deterministically. The example preserves the reported date, total received and approximate scale. The schematic groups dots by role and the simulator shows actual synthetic edges. The case is separate from the 50,000-transfer benchmark.

**Where does 98 come from?** The collector gets 42 for the mule rule, 22 for rapid movement and 22 for layering. The fitted Isolation Forest adds 10. Two rounds of value-weighted exposure add 2. The inspector uses the entire batch while the timeline highlights when a particular rule first matched. The score is neither a probability nor a claim about a real person.

**Can we reproduce it?** Download Ledger CSV. The normal parser and engine take the same input without any case labels. The rule requires at least four distinct senders, a 30-minute window, 80–110% overall pass-through and at least 80% forwarded after the fourth sender. SIM-0014 takes debits from ₹25,25,000 to ₹28,31,000 against ₹31,75,000 in credits. A regression test reruns the engine before and after that debit. Delaying it by 60 minutes shifts the first qualifying debit to SIM-0015.

**Why are there no loops or split-and-merge cases here?** The public release describes outward distribution. The fictional example branches without converging. On the main network, open Test cases and use ACC-4100 for a loop and split, HUB-01 for convergence without account alerts, and S-50 for a legitimate settlement that triggers review.

**Does the report contain everything?** The four-page PDF summarises the whole active batch and shows a selected account with a bounded evidence table. The ZIP contains the same PDF, every transfer in importable INR/UTC CSV format, accounts with score components and community IDs, and all retained signal, cycle and split evidence. The engine caps its searches. Local notes can be saved separately from the report dialog. Protect the files as sensitive if you import private data.

## Offline setup

Run `npm start` from the project root, then open [the local board](http://127.0.0.1:8000/?case=cbi). Install dependencies before arriving at the venue. The public deployment uses synthetic ledgers. The local and protected preview deployments also support CSV import.
