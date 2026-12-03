"""Classify StatsBomb events into the moments the app talks about.

Every location in the output is from the point of view of the ATTACKING side (left to right),
including fouls, which StatsBomb records from the fouling team's side.
"""
import json

from fetch_statsbomb import ROOT, TEAM, get, find_match, offsets

DATA = ROOT / "data"
OV = json.loads((DATA / "overrides.json").read_text())
SEGS = json.loads((DATA / "segments.json").read_text())
CALL_LEAD = 4.0  # seconds before a kick that "Call it" pauses the video
flip = lambda p: [round(120 - p[0], 1), round(80 - p[1], 1)]
rnd = lambda p: [round(p[0], 1), round(p[1], 1)]
other = lambda t: "FRA" if t == "ARG" else "ARG"


def video_time(period: int, clock: float):
    for s in SEGS:
        if s["kind"] == "live" and s["period"] == period and s["clockStart"] - 0.5 <= clock < s["clockEnd"] + 0.5:
            t = s["videoStart"] + clock - s["clockStart"]
            return round(min(max(t, s["videoStart"]), s["videoEnd"] - 0.1), 1), s["id"]
    return None, None


def main() -> None:
    events = get(f"events/{find_match()['match_id']}.json")
    three60 = {f["event_uuid"]: f["freeze_frame"] for f in get("three-sixty/x")}
    off = offsets(events)
    moments, frames = [], {}

    def add(e, type_, concept, importance, callable_=False, team=None, flipped=False, delay=0.0, **extra):
        period, clock = e["period"], e["minute"] * 60 + e["second"]
        sub = float(e["timestamp"].split(":")[2]) % 1 if "timestamp" in e else 0
        vt, seg = video_time(period, clock + sub + delay)
        mid = f"{type_}-{period}-{e['minute']:03d}{e['second']:02d}"
        while any(m["id"] == mid for m in moments):
            mid += "b"
        loc = e.get("location")
        m = {"id": mid, "type": type_, "concept": concept, "period": period, "minute": e["minute"], "second": e["second"],
             "matchT": round(clock + off[str(period)] + delay, 1), "videoT": vt, "segmentId": seg,
             "team": team or TEAM[e["team"]["name"]], "player": e.get("player", {}).get("id"),
             "location": (flip(loc) if flipped else rnd(loc)) if loc else None, "endLocation": None,
             "xg": None, "card": None, "outcome": None, "importance": importance, "callable": callable_, **extra}
        moments.append(m)
        return m

    def freeze360(e, m, flipped=False):
        ff = three60.get(e["id"])
        if not ff:
            return
        # after a flip, "teammate" of the fouling player is a defender
        frames[m["id"]] = [{"at": flip(p["location"]) if flipped else rnd(p["location"]),
                            "side": "att" if p["teammate"] != flipped else "def",
                            **({"gk": True} if p["keeper"] else {}), **({"actor": True, "pl": e["player"]["id"]} if p["actor"] else {})}
                           for p in ff]

    by_possession = {}
    for e in events:
        by_possession.setdefault(e["possession"], []).append(e)

    kick = 0
    for e in events:
        kind, period = e["type"]["name"], e["period"]
        clock = e["minute"] * 60 + e["second"]
        shown = video_time(period, clock)[0] is not None
        if kind == "Shot":
            s = e["shot"]
            out, xg, pen = s["outcome"]["name"], round(s["statsbomb_xg"], 2), s["type"]["name"] == "Penalty"
            common = dict(delay=min(e.get("duration", 0.5), 2.5), xg=xg, outcome=out, endLocation=rnd(s["end_location"]))
            if period == 5:
                kick += 1
                m = add(e, "shootout_kick", "shootout", 3, True, kickIndex=kick, **common)
            elif pen:
                m = add(e, "penalty_kick", "penalty", 3, True, **common)
            elif out == "Goal":
                m = add(e, "goal", "goal", 3, **common)
            elif out == "Saved" and (xg >= 0.2 or shown):
                m = add(e, "big_save", "save", 3 if xg >= 0.2 else 2, **common)
            elif xg >= 0.1 or shown:
                m = add(e, "big_chance", "big_chance", 2, **common)
            else:
                continue
            if "freeze_frame" in s:
                frames[m["id"]] = [{"at": rnd(p["location"]), "side": "att" if p["teammate"] else "def", "pl": p["player"]["id"],
                                    **({"gk": True} if p["position"]["name"] == "Goalkeeper" else {})} for p in s["freeze_frame"]]
                frames[m["id"]].append({"at": rnd(e["location"]), "side": "att", "pl": e["player"]["id"], "actor": True})
            if not pen:
                chain = [p for p in by_possession[e["possession"]] if p["type"]["name"] == "Pass" and p["team"] == e["team"]
                         and p["index"] < e["index"] and "outcome" not in p["pass"]][-5:]
                m["chain"] = [{"from": rnd(p["location"]), "to": rnd(p["pass"]["end_location"]), "pl": p["player"]["id"],
                               "toPl": p["pass"].get("recipient", {}).get("id")} for p in chain]
                a = [p for p in chain if p["pass"].get("goal_assist")]
                if a:
                    m["assist"] = a[0]["player"]["id"]
        elif kind == "Offside" or (kind == "Pass" and e["pass"].get("outcome", {}).get("name") == "Pass Offside"):
            m = add(e, "offside", "offside", 2)
            if kind == "Pass":
                m["passer"] = m["player"]
                m["player"] = e["pass"].get("recipient", {}).get("id")
                m["endLocation"] = rnd(e["pass"]["end_location"])
            freeze360(e, m)
        elif kind in ("Foul Committed", "Bad Behaviour"):
            f = e.get("foul_committed") or e.get("bad_behaviour") or {}
            fouler, hand = TEAM[e["team"]["name"]], f.get("type", {}).get("name") == "Handball"
            won = next((x for x in events if x["id"] in e.get("related_events", []) and x["type"]["name"] == "Foul Won"), None)
            # an attacker's own foul (a dive) is already recorded attacking left to right
            fl = not f.get("offensive", False)
            if f.get("penalty"):
                m = add(e, "penalty_awarded", "penalty", 3, team=other(fouler), flipped=True, handball=hand, fouledBy=e["player"]["id"])
                m["player"] = won["player"]["id"] if won else None
                freeze360(e, m, True)
            elif hand:
                freeze360(e, add(e, "handball", "handball", 1, flipped=fl), fl)
            elif f.get("advantage") and shown:
                m = add(e, "advantage", "advantage", 1, team=other(fouler), flipped=True, fouledBy=e["player"]["id"])
                m["player"] = won["player"]["id"] if won else None
                freeze360(e, m, True)
            if "card" in f:
                c = {"Yellow Card": "yellow", "Second Yellow": "second_yellow", "Red Card": "red"}[f["card"]["name"]]
                m = add(e, "card", "yellow_card" if c == "yellow" else "red_card", 2, flipped=fl, card=c, handball=hand,
                        dive=f.get("type", {}).get("name") == "Dive", delay=1.5 if f.get("penalty") else 0)
                m["fouled"] = won["player"]["id"] if won else None
                freeze360(e, m, fl)
        elif kind == "Pass" and e["pass"].get("type", {}).get("name") == "Free Kick" and e["location"][0] >= 80 and shown:
            freeze360(e, add(e, "free_kick", "free_kick", 1, endLocation=rnd(e["pass"]["end_location"])), False)
        elif kind == "Substitution":
            add(e, "substitution", "substitution", 1, on=e["substitution"]["replacement"]["id"], reason=e["substitution"]["outcome"]["name"])
        elif kind == "Half Start" and period == 3 and e["team"]["name"] == "Argentina":
            add(e, "extra_time", "extra_time", 3, team=None)["team"] = None

    for p, mark in ((1, 45), (2, 90), (3, 105), (4, 120)):
        e = next((e for e in events if e["period"] == p and e["minute"] >= mark), None)
        if e:
            m = add({"period": p, "minute": mark, "second": 0}, "added_time", "added_time", 1, team="x")
            m["team"] = None

    for k in OV.get("shootout", []):
        m = next(m for m in moments if m.get("kickIndex") == k["kickIndex"])
        m["videoT"] = k["videoT"]
    ids = {m["id"]: m for m in moments}
    for mid, t in OV.get("videoT", {}).items():
        ids[mid]["videoT"] = t
    for mid, patch in OV.get("patch", {}).items():
        ids[mid] |= patch
    moments += OV.get("manual", [])
    for m in moments:
        if m["callable"] and m["videoT"] is not None:
            m["callAt"] = OV.get("callAt", {}).get(m["id"], round(m["videoT"] - CALL_LEAD, 1))
    moments.sort(key=lambda m: m["matchT"])
    (DATA / "moments.json").write_text(json.dumps(moments, ensure_ascii=False, indent=1))
    (DATA / "freeze_frames.json").write_text(json.dumps(frames, separators=(",", ":")))
    names = {p["id"]: p["short"] for p in json.loads((DATA / "lineups.json").read_text())}
    for m in moments:
        print(f"{m['id']:26} {str(m['videoT']):7} {m['team'] or '-':4} {names.get(m['player'], '-'):14} {m['outcome'] or m['card'] or '':9} xg={m['xg']} i{m['importance']} {'ff' if m['id'] in frames else ''} {'chain%d' % len(m['chain']) if m.get('chain') else ''}")


if __name__ == "__main__":
    main()
