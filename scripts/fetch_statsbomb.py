"""Download the StatsBomb open data for the final and write the trimmed files the app uses."""
import json
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / ".cache" / "statsbomb"
BASE = "https://raw.githubusercontent.com/statsbomb/open-data/master/data"
TEAM = {"Argentina": "ARG", "France": "FRA"}
SHORT = {  # what people in the room actually call them
    "Damián Emiliano Martínez": "Emi Martínez", "Lautaro Javier Martínez": "Lautaro", "Ángel Fabián Di María Hernández": "Di María",
    "Lionel Andrés Messi Cuccittini": "Messi", "Kylian Mbappé Lottin": "Mbappé", "Alexis Mac Allister": "Mac Allister",
    "Rodrigo Javier De Paul": "De Paul", "Randal Kolo Muani": "Kolo Muani", "Theo Bernard François Hernández": "Theo Hernández",
    "Nahuel Molina Lucero": "Molina", "Nicolás Alejandro Tagliafico": "Tagliafico", "Nicolás Hernán Otamendi": "Otamendi",
    "Cristian Gabriel Romero": "Romero", "Gonzalo Ariel Montiel": "Montiel", "Marcos Javier Acuña": "Acuña",
    "Enzo Fernandez": "Enzo", "Leandro Daniel Paredes": "Paredes", "Germán Alejandro Pezzella": "Pezzella", "Paulo Bruno Exequiel Dybala": "Dybala",
}


FULL = {"Randal Kolo": "Randal Kolo Muani", "Alexis MacAllister": "Alexis Mac Allister", "Enzo Fernandez": "Enzo Fernández"}


def get(path: str):
    f = RAW / {"events": "events.json", "lineups": "lineups.json", "three-sixty": "three-sixty.json", "matches": "matches.json"}[path.split("/")[0]]
    if not f.exists():
        f.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(f"{BASE}/{path}", f)
    return json.loads(f.read_text())


def find_match() -> dict:
    for m in get("matches/43/106.json"):
        teams = {m["home_team"]["home_team_name"], m["away_team"]["away_team_name"]}
        if m["match_date"] == "2022-12-18" and teams == set(TEAM):
            return m
    raise SystemExit("final not found")


def short(name: str) -> str:
    return SHORT.get(name) or name.split()[-1]


def offsets(events: list) -> dict:
    """Seconds to add to the match clock of each period to get one ever-growing timeline."""
    out, total = {}, 0.0
    for p in range(1, 6):
        start = {1: 0, 2: 45, 3: 90, 4: 105, 5: 120}[p] * 60
        end = max(e["minute"] * 60 + e["second"] for e in events if e["period"] == p) + 1
        out[str(p)] = total - start
        total += end - start
    out["total"] = total
    return out


def trim(e: dict, off: dict) -> dict | None:
    kind = e["type"]["name"]
    keep = {"Pass", "Shot", "Foul Committed", "Foul Won", "Bad Behaviour", "Goal Keeper", "Substitution", "Duel",
            "Interception", "Dribble", "Tactical Shift", "Starting XI", "Block", "Clearance"}
    if kind not in keep:
        return None
    clock = e["minute"] * 60 + e["second"]
    r = {"id": e["id"], "k": kind, "p": e["period"], "t": clock + off[str(e["period"])], "team": TEAM[e["team"]["name"]]}
    if "player" in e:
        r["pl"] = e["player"]["id"]
    if "location" in e:
        r["loc"] = [round(v, 1) for v in e["location"][:2]]
    if kind == "Pass":
        p = e["pass"]
        r["end"] = [round(v, 1) for v in p["end_location"]]
        r["ok"] = "outcome" not in p
        for flag, key in (("goal_assist", "assist"), ("shot_assist", "keypass")):
            if p.get(flag):
                r[key] = True
        if "recipient" in p:
            r["to"] = p["recipient"]["id"]
        del r["id"]
    elif kind == "Shot":
        s = e["shot"]
        r |= {"xg": round(s["statsbomb_xg"], 3), "out": s["outcome"]["name"], "pen": s["type"]["name"] == "Penalty",
              "end": [round(v, 1) for v in s["end_location"][:2]]}
    elif kind in ("Foul Committed", "Bad Behaviour"):
        f = e.get("foul_committed") or e.get("bad_behaviour") or {}
        if "card" in f:
            r["card"] = f["card"]["name"]
        if f.get("penalty"):
            r["pen"] = True
    elif kind == "Substitution":
        r["on"] = e["substitution"]["replacement"]["id"]
    elif kind == "Goal Keeper":
        r["gk"] = e["goalkeeper"]["type"]["name"]
    elif kind == "Duel":
        d = e["duel"]
        if d["type"]["name"] != "Tackle":
            return None
        r["won"] = d.get("outcome", {}).get("name", "") in ("Won", "Success", "Success In Play", "Success Out")
    elif kind == "Interception":
        r["won"] = e["interception"]["outcome"]["name"] in ("Won", "Success", "Success In Play", "Success Out")
    elif kind in ("Starting XI", "Tactical Shift"):
        r["formation"] = str(e["tactics"]["formation"])
        r["xi"] = [{"pl": x["player"]["id"], "pos": x["position"]["name"]} for x in e["tactics"]["lineup"]]
    return r


def main() -> None:
    m = find_match()
    events = get(f"events/{m['match_id']}.json")
    lineups = get(f"lineups/{m['match_id']}.json")
    get(f"three-sixty/{m['match_id']}.json")
    off = offsets(events)
    data = ROOT / "data"
    match = {"id": m["match_id"], "competition": "FIFA World Cup 2022 Final", "date": m["match_date"],
             "stadium": m["stadium"]["name"], "referee": m["referee"]["name"],
             "teams": {"ARG": "Argentina", "FRA": "France"}, "periodOffset": off}
    squads = []
    for side in lineups:
        for p in side["lineup"]:
            if not p["positions"]:
                continue
            squads.append({"id": p["player_id"], "name": FULL.get(n := p["player_nickname"] or p["player_name"], n), "short": short(p["player_name"]),
                           "number": p["jersey_number"], "team": TEAM[side["team_name"]], "position": p["positions"][0]["position"],
                           "starter": p["positions"][0]["start_reason"] == "Starting XI"})
    rows = [r for e in events if (r := trim(e, off))]
    dump = lambda name, obj, **k: (data / name).write_text(json.dumps(obj, ensure_ascii=False, **k))
    dump("match.json", match, indent=1)
    dump("lineups.json", squads, indent=0)
    dump("events.min.json", rows, separators=(",", ":"))
    print(m["match_id"], len(squads), "players", len(rows), "events", off)


if __name__ == "__main__":
    main()
