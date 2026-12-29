"""Prints guide/guide.json as the PDF an underwriter reads. One source, so the PDF and the checks cannot disagree."""
import json, os
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, KeepTogether
R = os.path.join(os.path.dirname(__file__), "..", "guide"); g = json.load(open(os.path.join(R, "guide.json")))
ink = colors.HexColor("#1d2a2f"); soft = colors.HexColor("#eef2f1"); line = colors.HexColor("#c9d2d0")
B = ParagraphStyle("b", fontName="Helvetica", fontSize=11, leading=15, textColor=ink)
H = ParagraphStyle("h", parent=B, fontName="Helvetica-Bold", fontSize=13, leading=17, spaceBefore=16, spaceAfter=6)
T = ParagraphStyle("t", parent=H, fontSize=20, leading=25, spaceBefore=0)
W = ParagraphStyle("w", parent=B, fontName="Helvetica-Bold")
who = {"client": "Dana told us", "assumed": "Our assumption"}
def table(rows, widths, head=True):
    t = Table([[Paragraph(str(c), W if head and i == 0 else B) for c in r] for i, r in enumerate(rows)], colWidths=widths, repeatRows=1 if head else 0)
    t.setStyle(TableStyle([("VALIGN",(0,0),(-1,-1),"TOP"),("LINEBELOW",(0,0),(-1,-1),0.5,line),("TOPPADDING",(0,0),(-1,-1),5),("BOTTOMPADDING",(0,0),(-1,-1),5)] + ([("BACKGROUND",(0,0),(-1,0),soft)] if head else [])))
    return t
m = lambda n: f"${n/1e6:g} million"
lv = g["authority"]["levels"]; ind = g["industries"]
s = [Paragraph("Tarnfield appetite guide", T), Paragraph(f'Demo version {g["version"]}, in force from {g["effective"]}', B), Spacer(1, 8),
     Paragraph("Tarnfield is a fictional insurer. Its real guide is 22 pages and was not shared, so this is our own short version. Every rule says where it came from.", B),
     KeepTogether([Paragraph("Who can quote", H), table([["Role", "Total insured value"]] + [[lv[0]["role"], "Up to " + m(lv[0]["max"])], [lv[1]["role"], "Up to " + m(lv[1]["max"])], [lv[2]["role"], "Above " + m(lv[1]["max"])]], [250, 254])]),
     KeepTogether([Paragraph("Industries", H), table([["Accept", "Refer", "Decline"], ["<br/>".join(ind[k].values()) for k in ("accept", "refer", "decline")]], [180, 172, 152])]),
     KeepTogether([Paragraph("States", H), table([["Accept", ", ".join(g["states"]["accept"])], ["Refer", ", ".join(g["states"]["refer"])], ["Decline", "All other states"]], [90, 414], False)]),
     Paragraph("Rules", H), table([["No.", "Rule", "Source"]] + [[k, r["text"], who[r["source"]]] for k, r in g["rules"].items()], [40, 354, 110])]
SimpleDocTemplate(os.path.join(R, "..", "public", "appetite-guide.pdf"), pagesize=letter, leftMargin=54, rightMargin=54, topMargin=54, bottomMargin=54, title="Tarnfield appetite guide (demo version)").build(s)
