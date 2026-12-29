"""Compares every fact the Reader copied with the truth."""
import json, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
T = json.load(open("evals/true-facts.json"))["files"]; ok = bad = 0; missing = []
def num(x):
    s = str(x).replace(",", "").replace("$", ""); return float(s) if s.replace(".", "", 1).isdigit() else x
def compare(file, name, got, want):
    global ok, bad
    g = got.get("value") if isinstance(got, dict) else got
    if num(g) == num(want): ok += 1
    else: bad += 1; print("WRONG", file, name, "| got", g, "| want", want)
for i, t in T.items():
    p = f"evals/replies/{i}.reader.txt"
    if not os.path.exists(p): missing.append(i); continue
    s = open(p).read(); r = json.loads(s[s.index("{"):s.rindex("}") + 1])
    for k in ("insured", "broker", "contact", "industry", "start_date", "founded_year", "stated_total", "claims_stated"): compare(i, k, r.get(k), t[k])
    if len(r["locations"]) != len(t["locations"]): bad += 1; print("WRONG number of locations", i)
    for a, b in zip(r["locations"], t["locations"]):
        for k in b: compare(i, "location " + k, a.get(k), b[k])
    a, b = r.get("losses_mentioned") or [], t["losses_mentioned"]
    if len([x for x in a if (x.get("amount") or {}).get("value") or (x.get("year") or {}).get("value")]) != len(b): bad += 1; print("WRONG losses mentioned", i, a, b)
    else: ok += len(b)
    h, g = t["claims_history"], r.get("claims_history")
    if h is None: compare(i, "claims history", g, None); continue
    compare(i, "claims history name", g["insured"], h["insured"]); compare(i, "issued on", g["issued_on"], h["issued_on"]); compare(i, "years", g["years_covered"], h["years_covered"])
    if len(g["claims"]) != len(h["claims"]): bad += 1; print("WRONG number of claims", i)
    for a, b in zip(g["claims"], h["claims"]):
        for k in b: compare(i, "claim " + k, a.get(k), b[k])
print(f"{ok} of {ok + bad} facts right" + (f", no reply yet for {missing}" if missing else ""))
