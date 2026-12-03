"""Tension (0..1) and momentum (-1 France .. 1 Argentina) for every minute actually played."""
import json
import math

from fetch_statsbomb import ROOT

DATA = ROOT / "data"


def main() -> None:
    events = json.loads((DATA / "events.min.json").read_text())
    moments = json.loads((DATA / "moments.json").read_text())
    off = json.loads((DATA / "match.json").read_text())["periodOffset"]
    n = math.ceil(off["total"] / 60)
    shots = [e for e in events if e["k"] == "Shot"]
    goals = [e for e in shots if e["out"] == "Goal" and e["p"] < 5]
    spike = {"goal": 1.0, "penalty_kick": 0.9, "penalty_awarded": 0.9, "shootout_kick": 0.6, "big_save": 0.5, "big_chance": 0.4, "card": 0.2}
    tension, momentum = [], []
    for i in range(n):
        t = (i + 1) * 60
        xg = sum(min(s["xg"], 0.5) for s in shots if t - 300 < s["t"] <= t and s["p"] < 5)
        diff = abs(sum(1 if g["team"] == "ARG" else -1 for g in goals if g["t"] <= t))
        close = {0: 1.0, 1: 0.75, 2: 0.3}.get(diff, 0.1)
        late = min(t / off["total"], 1) ** 1.5
        hit = sum(spike.get(m["type"], 0) * math.exp(-(t - m["matchT"]) / 120) for m in moments if 0 <= t - m["matchT"] < 600)
        raw = 0.25 * min(xg, 1) + 0.35 * close * (0.35 + 0.65 * late) + 0.2 * late + 0.4 * min(hit, 1.5)
        if t > off["5"] + 7200:
            raw = max(raw, 1.05)
        tension.append(raw)
        score = {"ARG": 0.0, "FRA": 0.0}
        for e in events:
            if not t - 600 < e["t"] <= t or e["p"] == 5:
                continue
            if e["k"] == "Pass" and e["ok"] and e["end"][0] >= 80:
                score[e["team"]] += 1
            elif e["k"] == "Shot":
                score[e["team"]] += 10 * e["xg"]
        tot = score["ARG"] + score["FRA"]
        momentum.append(round((score["ARG"] - score["FRA"]) / tot, 3) if tot else 0)
    lo, hi = min(tension), max(tension)
    tension = [round((v - lo) / (hi - lo), 3) for v in tension]
    (DATA / "tension.json").write_text(json.dumps({"tension": tension, "momentum": momentum}))
    print(n, "minutes; tension", tension[::10], "momentum", momentum[::10])


if __name__ == "__main__":
    main()
