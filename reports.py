"""Printable investigator summaries and lossless exports of retained evidence."""

import csv
import json
from collections import Counter
from dataclasses import asdict
from datetime import UTC, datetime
from io import BytesIO, StringIO
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

from reportlab.graphics import renderPDF
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A3, A4, landscape
from reportlab.lib.utils import simpleSplit
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

import cbi_case
from engine import POINTS
from generate import HEADER

FONTS = Path(__file__).parent / "fonts"
for weight in ("Regular", "Bold"):
    pdfmetrics.registerFont(TTFont(weight, str(FONTS / f"Lato-{weight}.ttf")))

INK = "#151C23"
SUB = "#495966"
LINE = "#D7DDDF"
PAPER = "#F3F5F5"
RUST = "#BC421D"
ORANGE = "#EE642F"
OCHRE = "#DBA447"
STEEL = "#7996A8"
RISK = [("High", "70–100", ORANGE), ("Medium", "40–69", OCHRE), ("Low", "0–39", STEEL)]
TITLES = {
    "network": "Synthetic network",
    "classic": "Original synthetic ledger",
    "cbi": "CBI case  /  Synthetic ledger",
    "upload": "Imported ledger",
}


def inr(paise):
    value, cents = divmod(paise, 100)
    tail = str(value)[-3:]
    head = str(value)[:-3]
    while head:
        tail = head[-2:] + "," + tail
        head = head[:-2]
    return "₹" + tail + (f".{cents:02}" if cents else "")


def stamp(t):
    return datetime.fromtimestamp(t, UTC).strftime("%d %b %Y  %H:%M:%S")


def band(score):
    return "High" if score >= 70 else "Medium" if score >= 40 else "Low"


def short(s, width=15):
    return s if len(s) <= width else s[: width - 5] + "…" + s[-4:]


class Sheet:
    """Vector PDF drawing helpers using point coordinates from the top left."""

    def __init__(self, title, size=A4):
        self.buffer = BytesIO()
        self.w, self.h = size
        self.c = canvas.Canvas(self.buffer, pagesize=size, pageCompression=1)
        self.c.setTitle(title)
        self.c.setAuthor("MuleGraph · mute-ella")

    def text(self, x, y, value, size=10, color=INK, bold=False, right=False, link=None):
        face = "Bold" if bold else "Regular"
        self.c.setFont(face, size)
        self.c.setFillColor(HexColor(color))
        text = str(value)
        if right:
            x -= pdfmetrics.stringWidth(text, face, size)
        self.c.drawString(x, self.h - y, text)
        if link:
            width = pdfmetrics.stringWidth(text, face, size)
            self.c.linkURL(link, (x, self.h - y - 3, x + width, self.h - y + size))
            self.line(x, y + 3, x + width, y + 3, color, 0.4)

    def prose(self, x, y, text, width, size=10, color=SUB, leading=None):
        for part in simpleSplit(text, "Regular", size, width):
            self.text(x, y, part, size, color)
            y += leading or size * 1.42
        return y

    def line(self, x, y, x2, y2, color=LINE, weight=0.65):
        self.c.setStrokeColor(HexColor(color))
        self.c.setLineWidth(weight)
        self.c.line(x, self.h - y, x2, self.h - y2)

    def box(self, x, y, w, h, color=PAPER):
        self.c.setFillColor(HexColor(color))
        self.c.rect(x, self.h - y - h, w, h, fill=1, stroke=0)

    def dot(self, x, y, r, color):
        self.c.setFillColor(HexColor(color))
        self.c.circle(x, self.h - y, r, stroke=0, fill=1)

    def finish(self):
        self.c.save()
        return self.buffer.getvalue()


def board_pdf():
    """One A3 sheet. The national context and case facts are sourced separately."""
    s = cbi_case.study()
    net = cbi_case.network()
    p = Sheet(
        "MuleGraph | The ₹3.81 crore CBI case and a synthetic replay", landscape(A3)
    )
    width = p.w
    right = width - 50
    p.text(50, 48, "MuleGraph", 23, INK, True)
    p.text(203, 47, "CASE STUDY   /   01", 12, SUB, True)
    p.text(
        right,
        47,
        "mute-ella     /     TechFiesta 2027     /     FT-04",
        13,
        SUB,
        True,
        True,
    )
    p.line(50, 67, right, 67, INK, 1.3)
    p.text(50, 116, "CBI MUMBAI    /    2 JULY 2025", 14, RUST, True)
    p.text(50, 189, "₹3.81 crore", 64, INK, True)
    p.text(50, 250, "in one day", 64, INK, True)
    p.prose(
        51,
        296,
        "The CBI reported that payments from multiple cyber fraud victims reached one suspected mule account.",
        390,
        18,
    )
    p.prose(
        51,
        393,
        "Investigators described transfers to more than 100 first-layer accounts across India and thousands of accounts in later layers.",
        391,
        18,
    )
    p.text(
        51,
        502,
        "CBI via PIB, 27 July 2025  /  Release 2149124",
        13,
        RUST,
        True,
        link=cbi_case.CBI_SOURCE,
    )

    # One mark per account in the example ledger, connected in aggregate.
    left = 483
    p.box(left, 93, right - left, 425, INK)
    p.text(512, 133, "SYNTHETIC NETWORK", 14, "#FFFFFF", True)
    p.text(
        right - 27,
        133,
        f"{len(net.order):,} fictional accounts",
        14,
        "#CED7DD",
        True,
        True,
    )
    for i in range(12):
        dy = i / 11 - 0.5
        for a, b, dy1, dy2, color in [
            (585, 665, 90 * dy, 0, STEEL),
            (695, 781, 0, 145 * dy, "#FF8359"),
            (840, 923, 145 * dy, 181 * dy, OCHRE),
        ]:
            y = p.h - 262
            p.c.setLineWidth(1)
            p.c.setStrokeColor(HexColor(color))
            p.c.bezier(a, y - dy1, a + 40, y - dy1, b - 40, y - dy2, b, y - dy2)
    layers = [
        (s["payers"], 555, 6, 8, "Payers", "#BDCDD6"),
        (1, 680, 1, 0, "Collector", "#FF8359"),
        (s["relays"], 810, 6, 8.5, "Relays", "#EDBE69"),
        (s["downstream"], 1016, 45, 3.85, "Downstream", "#BDCDD6"),
    ]
    for n, center, cols, step, desc, color in layers:
        for i in range(n):
            x = center + (i % cols - (cols - 1) / 2) * step
            y = 262 + (i // cols - (n / cols - 1) / 2) * step
            p.dot(x, y, step * 0.3 if step else 10, color)
        for txt, ypos, size in [(f"{n:,}", 391, 22), (desc, 415, 13)]:
            p.text(
                center - pdfmetrics.stringWidth(txt, "Bold", size) / 2,
                ypos,
                txt,
                size,
                color,
                True,
            )
    p.line(512, 440, right - 27, 440, SUB)
    p.prose(
        512,
        467,
        "Each dot is a simulated account. Lines connect groups. The CBI release gives no ledger. We invented the IDs, individual payments, times and paths.",
        575,
        14,
        "#CED7DD",
    )
    p.line(50, 549, right, 549)
    p.text(50, 589, "Which payment triggered the alert?", 28, INK, True)
    p.text(50, 626, "THE FIRST SIX PAYMENTS", 12, RUST, True)
    p.text(50, 658, inr(s["credit"]), 24, INK, True)
    p.text(50, 682, "received by COL-01", 14, SUB)
    p.text(332, 626, f"AFTER {s['minutes']} MINUTES", 12, RUST, True)
    p.text(332, 658, inr(s["debit"]), 24, INK, True)
    p.text(
        332,
        682,
        f"{100 * s['debit'] / s['credit']:.1f}% forwarded on {s['trigger']}",
        14,
        SUB,
    )
    p.text(645, 626, "FULL BATCH SCORE", 12, RUST, True)
    p.text(645, 658, f"{s['risk']} / 100", 24, INK, True)
    p.text(645, 682, "Priority for human review", 14, SUB)
    p.prose(
        50,
        724,
        "The eighth debit takes the collector over the 80% threshold. Check who controls the accounts and why they moved the money. Legitimate settlements can produce a similar pattern.",
        850,
        15,
    )
    qr = QrCodeWidget(cbi_case.BOARD_URL, barBorder=3)
    side = 148
    factor = side / qr.getBounds()[2]
    drawing = Drawing(side, side, transform=[factor, 0, 0, factor, 0, 0])
    drawing.add(qr)
    renderPDF.draw(drawing, p.c, 971, p.h - 561 - side)
    p.text(
        1045 - pdfmetrics.stringWidth("Open the 3D replay", "Bold", 15) / 2,
        731,
        "Open the 3D replay",
        15,
        RUST,
        True,
        link=cbi_case.BOARD_URL,
    )
    p.line(50, 775, right, 775)
    p.text(50, 806, "India, 2021–25", 13, INK, True)
    p.text(
        163,
        806,
        "Financial fraud complaints on the national cybercrime portal reported over ₹55,050 crore across all categories.",
        13,
        SUB,
    )
    p.text(
        right,
        806,
        "MHA via PIB  /  2287039",
        12.5,
        RUST,
        True,
        True,
        cbi_case.MHA_SOURCE,
    )
    return p.finish()


def header(p, page, title, subtitle, label, generated):
    if page > 1:
        p.c.showPage()
    p.text(38, 42, "MuleGraph", 16, INK, True)
    p.text(557, 41, label, 10, RUST, True, True)
    p.line(38, 57, 557, 57, INK, 1.1)
    p.text(38, 100, title, 29, INK, True)
    p.text(
        38,
        124,
        subtitle,
        min(10, 517 / pdfmetrics.stringWidth(subtitle, "Regular", 1)),
        SUB,
    )
    p.line(38, 794, 557, 794)
    p.text(38, 814, "Investigation report    /    " + generated + " UTC", 9, SUB)
    p.text(557, 814, f"{page:02}    /    04", 9, SUB, True, True)


def table(p, y, columns, rows, step=23, size=9.4, mark=None):
    """The sign of each x coordinate determines text alignment."""
    p.box(38, y, 519, step, INK)
    for x, name in columns:
        p.text(abs(x), y + step / 2 + 3, name, 9, "#FFFFFF", True, x < 0)
    for i, values in enumerate(rows):
        y += step
        if i % 2 == 0:
            p.box(38, y, 519, step)
        if i == mark:
            p.box(38, y, 3, step, ORANGE)
        for j, ((x, _), value) in enumerate(zip(columns, values)):
            font_size = size
            if x > 0 and j + 1 < len(columns) and columns[j + 1][0] > 0:
                space = columns[j + 1][0] - x - 6
                font_size = min(
                    size, space / max(1, pdfmetrics.stringWidth(str(value), "Bold", 1))
                )
            p.text(
                abs(x),
                y + step / 2 + 3,
                value,
                font_size,
                RUST if i == mark else INK,
                i == mark,
                x < 0,
            )
    return y + step


def overview(p, n, focus, kind, tx, minutes):
    counts = Counter(band(value) for value in n.risk.values())
    total = len(n.order)
    for i, (label, value) in enumerate(
        [
            ("Accounts", total),
            ("Transfers", len(n.rows)),
            ("Communities", len(n.communities)),
            ("For review  /  40+", counts["High"] + counts["Medium"]),
        ]
    ):
        x = 38 + i * 134
        p.text(x, 172, f"{value:,}", 24, INK, True)
        p.text(x, 189, label, 10, SUB)
    p.line(38, 212, 557, 212)
    p.text(38, 244, "Account risk", 16, INK, True)
    angle = 90
    for i, (name, interval, tone) in enumerate(RISK):
        count = counts[name]
        percent = count * 100 / total
        extent = count * 360 / total
        p.c.setFillColor(HexColor(tone))
        if count == total:
            p.dot(118, 337, 70, tone)
        elif count:
            p.c.wedge(
                48, p.h - 407, 188, p.h - 267, angle - extent, extent, fill=1, stroke=0
            )
        angle -= extent
        y = 303 + i * 39
        p.dot(233, y - 4, 5, tone)
        p.text(248, y, name, 12, INK, True)
        p.text(326, y, interval, 10, SUB)
        p.text(467, y, f"{count:,}", 12, INK, True, True)
        p.text(
            550,
            y,
            "<0.1%" if 0 < percent < 0.1 else f"{percent:.1f}%",
            11,
            SUB,
            right=True,
        )
    for name, x in [("Band", 248), ("Score", 326), ("Accounts", -467), ("Share", -550)]:
        p.text(abs(x), 273, name, 9, SUB, True, x < 0)
    p.line(228, 283, 552, 283)
    p.text(
        38,
        433,
        "Each account appears once. Scores rank review priority and do not estimate fraud probability.",
        10,
        SUB,
    )
    p.line(38, 454, 557, 454)
    p.text(38, 486, "Accounts by signal", 15, INK, True)
    p.text(327, 486, "Transfers over time", 15, INK, True)
    signals = Counter(k for values in n.signals.values() for k in values)
    for i, (name, count) in enumerate(
        sorted(((k, signals[k]) for k in POINTS), key=lambda k: -k[1])
    ):
        y = 520 + i * 27
        p.text(38, y, name, 9.6, SUB)
        p.box(127, y - 8, 120, 8)
        p.box(
            127, y - 8, 120 * count / max(1, max(signals.values(), default=0)), 8, STEEL
        )
        p.text(287, y, f"{count:,}", 10, INK, True, True)
    start, end = n.rows[0].time, n.rows[-1].time
    duration = end - start + 1
    # Choose readable time windows and never let more than 48 bars crowd the page.
    widths = (
        1,
        5,
        15,
        30,
        60,
        120,
        300,
        600,
        900,
        1800,
        3600,
        7200,
        21600,
        43200,
        86400,
    )
    span = next((x for x in widths if 48 * x >= duration), (duration + 47) // 48)
    bins = (duration + span - 1) // span
    hist = Counter((t.time - start) // span for t in n.rows)
    peak = max(hist.values())
    step = 229 / bins
    for i in range(bins):
        height = 75 * hist[i] / peak
        p.box(
            327 + i * step,
            601 - height,
            step * 0.78,
            height,
            ORANGE if hist[i] == peak else STEEL,
        )
    p.line(327, 601, 555, 601)
    p.text(
        327, 516, f"Peak of {peak:,} transfer{'s' if peak != 1 else ''}", 10, RUST, True
    )
    time_format = "%H:%M:%S" if duration < 86400 else "%d %b %Y"
    for x, timestamp in [(327, start), (555, end)]:
        p.text(
            x,
            615,
            datetime.fromtimestamp(timestamp, UTC).strftime(time_format),
            8.5,
            SUB,
            right=x == 555,
        )
    p.text(38, 630, "An account can trigger several signals.", 9, SUB)
    unit = f"{span // 60} min" if span % 60 == 0 else f"{span:,} s"
    if span % 3600 == 0:
        unit = f"{span // 3600} h"
    p.text(327, 630, f"UTC   /   {unit} per bar", 9, SUB)
    p.box(38, 659, 519, 110)
    p.text(52, 681, "Scope of this report", 12, INK, True)
    if tx:
        note = f"Hypothetical delay of {minutes} minutes on {tx}. The charts reflect the rescored copy. The original ledger is unchanged."
    elif kind == "cbi":
        note = "The CBI reported ₹3.81 crore reaching one suspected account on 2 July 2025. The example uses fictional payments and accounts. Its scores apply only to this synthetic ledger."
    else:
        note = f"Focus account {focus}. The summary covers the entire batch. The PDF shows selected examples. The ZIP contains the full ledger and retained evidence."
    p.prose(52, 703, note, 483, 10)
    if kind == "cbi":
        p.text(
            52,
            751,
            "CBI via PIB, 27 July 2025  /  Release 2149124",
            9.5,
            RUST,
            True,
            link=cbi_case.CBI_SOURCE,
        )
    else:
        p.text(
            52,
            751,
            "Check payment purpose and account ownership before escalating.",
            9.5,
            SUB,
            True,
        )


def queue(p, n):
    p.text(38, 162, "Highest scores in the batch", 15, INK, True)
    top = n.order[:8]
    table(
        p,
        178,
        [
            (47, "Account"),
            (-208, "Score"),
            (232, "Risk band"),
            (-386, "Community"),
            (-465, "Transfers"),
            (-547, "Signals"),
        ],
        [
            (
                short(a),
                n.risk[a],
                band(n.risk[a]),
                n.membership[a],
                f"{len(n.events[a]):,}",
                len(n.signals[a]),
            )
            for a in top
        ],
    )
    p.text(38, 412, "Communities with the most flagged accounts", 15, INK, True)
    groups = []
    for i, group in enumerate(n.communities, 1):
        flags = sum(n.risk[a] >= 40 for a in group)
        groups.append((i, len(group), flags, max(n.risk[a] for a in group)))
    groups.sort(key=lambda g: (-g[2], -g[1], g[0]))
    table(
        p,
        429,
        [
            (47, "Community"),
            (-224, "Accounts"),
            (-384, "Score of 40 or more"),
            (-547, "Highest score"),
        ],
        [(i, f"{size:,}", f"{count:,}", peak) for i, size, count, peak in groups[:5]],
    )
    p.prose(
        38,
        588,
        "Louvain groups accounts by the value of transfers between them, ignoring direction. Shared membership alone does not raise a score. Long IDs are shortened in tables.",
        510,
    )
    p.line(38, 627, 557, 627)
    p.text(38, 660, "Network patterns", 15, INK, True)
    flows = n.flows.get("flows", [])
    cycles = sum(n.cycle_days.values())
    p.text(38, 686, f"{cycles:,} circular paths", 11, INK, True)
    p.text(
        304,
        686,
        f"{n.flows.get('flowTotal', 0):,} split-and-merge cases",
        11,
        INK,
        True,
    )
    if n.cycles:
        example = n.cycles[0]
        p.prose(
            38,
            708,
            f"Example from {short(example[0].src)} back to itself in {len(example)} transfers. The engine retained {len(n.cycles):,} path examples.",
            234,
        )
    else:
        p.prose(
            38,
            708,
            "The time and amount checks found no qualifying circular route.",
            234,
        )
    if flows:
        f = flows[0]
        p.prose(
            304,
            708,
            f"Example from {short(f['splitter'])} to {short(f['sink'])} via {len(f['branches'])} branches. The queue retains {len(flows)} cases. Its priorities are separate from account scores.",
            245,
        )
    else:
        p.prose(
            304,
            708,
            "No qualifying routes split and then converged within the search window.",
            245,
        )


RULES = {
    "Mule pattern": "At least four senders and 80–110% forwarded within 30 minutes. At least 80% must leave after the fourth sender.",
    "Rapid movement": "A payment forwards 85–105% of a preceding credit to a different account within 15 minutes.",
    "Layering": "A time-ordered chain has at least three transfers in an hour. Each step carries 85–105% of the previous payment.",
    "Circular flow": "A sequence returns to its starting account in an hour. Each step carries 85–105% of the previous payment.",
}


def focus_account(p, n, a):
    received = sum(t.amount for t in n.events[a] if t.dst == a)
    sent = sum(t.amount for t in n.out[a])
    p.text(38, 175, f"{n.risk[a]} / 100", 27, RUST if n.risk[a] >= 40 else INK, True)
    p.text(38, 196, band(n.risk[a]) + " risk", 11, SUB, True)
    for x, label, value in [
        (216, "Total received", received),
        (395, "Total sent", sent),
    ]:
        p.text(x, 170, inr(value), 10 if len(inr(value)) > 17 else 14, INK, True)
        p.text(x, 195, label, 10, SUB)
    p.line(38, 218, 557, 218)
    p.text(38, 250, "How the engine scored this account", 16, INK, True)
    signals = n.signals[a]
    inherited, source = n.inherited.get(a, (0, None))
    values = [(k, POINTS[k] if k in signals else 0) for k in POINTS]
    values += [("Isolation Forest", n.anomaly[a]), ("Incoming exposure", inherited)]
    for i, (name, points) in enumerate(values):
        y = 280 + i * 21
        p.text(38, y, name, 10, INK)
        p.box(179, y - 7, 310, 7)
        p.box(179, y - 7, 310 * points / 50, 7, RUST if i < 4 else STEEL)
        p.text(550, y, f"+{points}", 10, INK, True, True)
    note = "The engine caps total risk at 100. It counts each rule once and adds up to 10 points for unusual behaviour. "
    if len(n.order) < 32:
        note += "This batch has fewer than 32 accounts, so the anomaly model is off. "
    note += (
        f"The largest source of inherited risk is {short(source)}."
        if source and inherited
        else "Incoming exposure added no points."
    )
    p.prose(38, 419, note, 512)
    p.line(38, 477, 557, 477)
    p.text(38, 506, "What the transfer paths show", 15, INK, True)
    kinds = sorted(signals, key=POINTS.get, reverse=True)
    for i, name in enumerate(kinds):
        y = 538 + i * 48
        path = signals[name]
        p.text(38, y, name, 10.4, INK, True)
        p.text(38, y + 15, f"{len(path)} transfers", 9.5, SUB)
        p.prose(170, y, RULES[name], 380, 9.8)
    if not kinds:
        p.prose(
            38,
            538,
            "No direct account rule matched. Check the separate split-and-merge queue and verify the account’s activity against its expected purpose.",
            500,
            11,
        )
    p.line(38, 734, 557, 734)
    p.prose(
        38,
        755,
        "Two rounds of propagation add 18% of the value-weighted risk of incoming senders, with a ₹1,000 denominator floor. Association alone cannot establish wrongdoing.",
        510,
        9.6,
    )


def evidence(p, n, a):
    paths = n.signals[a]
    mark = None
    if paths:
        name = max(paths, key=POINTS.get)
        events = [asdict(t) for t in paths[name]]
        if name == "Mule pattern":
            received = sum(t["amount"] for t in events if t["dst"] == a)
            sent = sum(t["amount"] for t in events if t["src"] == a)
            mark = min(14, len(events) - 1)
            insight = f"The window records {inr(received)} in and {inr(sent)} out ({100 * sent / received:.1f}%). {events[-1]['id']} completes the qualifying window."
        else:
            insight = f"The path runs from {events[0]['src']} to {events[-1]['dst']} over {events[-1]['time'] - events[0]['time']:,} seconds."
    else:
        flow = next(
            (
                f
                for f in n.flows.get("flows", [])
                if any(a in (t["src"], t["dst"]) for t in f["path"])
            ),
            None,
        )
        if flow:
            events = flow["path"]
            name = "Split and merge"
            insight = f"The branches send {inr(flow['sent'])} and deliver {inr(flow['received'])} to {flow['sink']}. A prior funding credit, if shown, is separate from these totals."
        else:
            name = "Account activity"
            events = [asdict(e) for e in n.events[a]]
            insight = "No direct rule evidence or retained split-and-merge case is available for this account. These rows show its most recent activity."
    shown = events[-15:]
    p.text(38, 159, name, 15, INK, True)
    p.text(
        557,
        158,
        f"Last {len(shown)} of {len(events):,} transfers in this example",
        9,
        SUB,
        right=True,
    )
    table(
        p,
        176,
        [
            (46, "Time in UTC"),
            (144, "Transfer"),
            (237, "From"),
            (329, "To"),
            (-549, "Amount in INR"),
        ],
        [
            (
                datetime.fromtimestamp(t["time"], UTC).strftime("%d %b %y  %H:%M:%S"),
                short(t["id"], 12),
                short(t["src"], 12),
                short(t["dst"], 12),
                inr(t["amount"]),
            )
            for t in shown
        ],
        step=20.5,
        size=8.5,
        mark=mark,
    )
    p.prose(38, 531, insight, 516, 10.5, INK)
    p.line(38, 579, 557, 579)
    p.text(38, 608, "Review checks and search limits", 15, INK, True)
    p.prose(
        38,
        632,
        "Confirm account ownership, invoices and payment purpose. Matching amounts and timings cannot establish that the same funds moved. Legitimate collections can also trigger alerts.",
        512,
    )
    p.prose(
        38,
        682,
        f"Search limits affected {n.limited:,} transfer starts, {len(n.dense):,} busy collector accounts and {n.flows.get('flowLimited', 0):,} split searches. The engine limits path expansion, examines up to 100 events per collection window and retains up to 500 circular paths and 100 flow cases. It can miss slower or dense routes.",
        512,
    )
    p.prose(
        38,
        747,
        "Use the ZIP for full IDs, all transfers and the retained examples behind every account score. Analyst notes remain in the browser.",
        512,
        9.6,
    )


def bundle(pdf, n, a, label, generated, tx, minutes):
    buf = BytesIO()
    with ZipFile(buf, "w", compression=ZIP_DEFLATED) as out:
        out.writestr("investigation.pdf", pdf)
        rows = StringIO()
        writer = csv.writer(rows)
        writer.writerow(HEADER)
        for t in n.rows:
            writer.writerow(
                [
                    t.id,
                    t.src,
                    t.dst,
                    f"{t.amount // 100}.{t.amount % 100:02}",
                    datetime.fromtimestamp(t.time, UTC).isoformat(),
                ]
            )
        out.writestr("transactions.csv", rows.getvalue())
        rows = StringIO()
        writer = csv.writer(rows)
        writer.writerow(
            [
                "account",
                "risk",
                "band",
                "community",
                "transfers",
                "received_paise",
                "sent_paise",
                "rule_points",
                "anomaly_points",
                "inherited_points",
                "top_incoming_source",
                "signals",
            ]
        )
        for account in n.order:
            inbound = sum(t.amount for t in n.events[account] if t.dst == account)
            outbound = sum(t.amount for t in n.out[account])
            writer.writerow(
                [
                    account,
                    n.risk[account],
                    band(n.risk[account]),
                    n.membership[account],
                    len(n.events[account]),
                    inbound,
                    outbound,
                    sum(POINTS[k] for k in n.signals[account]),
                    n.anomaly[account],
                    *n.inherited.get(account, (0, None)),
                    " | ".join(n.signals[account]),
                ]
            )
        out.writestr("accounts.csv", rows.getvalue())
        evidence = {
            "dataset": label,
            "generated_utc": generated,
            "focus": a,
            "delay": {"transaction": tx, "minutes": int(minutes)} if tx else None,
            "notice": "Review leads only. All path amounts are in paise, times in Unix seconds. The CSV ledger uses INR and UTC. Search and retention are bounded.",
            "points": POINTS,
            "trace_limits": n.limited,
            "collector_limits": sorted(n.dense),
            "signals": {
                account: {k: [t.id for t in path] for k, path in signals.items()}
                for account, signals in n.signals.items()
                if signals
            },
            "cycle_count": sum(n.cycle_days.values()),
            "cycles": [[t.id for t in path] for path in n.cycles],
            **n.flows,
        }
        out.writestr("evidence.json", json.dumps(evidence, indent=2))
    return buf.getvalue()


def build_report(n, a, kind, tx=None, minutes=None, with_data=False):
    p = Sheet("MuleGraph | Investigation report")
    generated = datetime.now(UTC).strftime("%d %b %Y  %H:%M:%S")
    label = TITLES[kind] + ("  /  Delay simulation" if tx else "")

    def page(index, title, subtitle):
        header(p, index, title, subtitle, label, generated)

    page(
        1,
        "Network overview",
        f"{stamp(n.rows[0].time)}   to   {stamp(n.rows[-1].time)} UTC",
    )
    overview(p, n, a, kind, tx, minutes)
    page(
        2,
        "Review queue",
        "Whole batch   /   Ranked by account risk, with ties ordered by account ID",
    )
    queue(p, n)
    page(
        3,
        "Account evidence",
        f"{a}   /   Community {n.membership[a]}   /   {len(n.events[a]):,} transfers",
    )
    focus_account(p, n, a)
    page(4, "Transfer evidence", "Focus account   /   " + a)
    evidence(p, n, a)
    pdf = p.finish()
    return bundle(pdf, n, a, label, generated, tx, minutes) if with_data else pdf
