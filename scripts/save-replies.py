"""Files the replies that the Lyzr connector saved, by session name: r2-04-reader becomes evals/replies/04-benning-hotels.reader.txt"""
import json, glob, os, sys
ids = {d[:2]: d for d in os.listdir("public/samples")}
for f in glob.glob("/tmp/claude-tool-results/*/toolu_*.txt"):
    try: j = json.load(open(f))
    except Exception: continue
    s = (j.get("session_id") or "").split("-") if isinstance(j, dict) else []
    if len(s) == 3 and s[0] == sys.argv[1] and s[1] in ids: open(f"evals/replies/{ids[s[1]]}.{s[2]}.txt", "w").write(j["response"])
