"""
Player cards from open data: the Transfermarkt dataset (github.com/dcaribou/transfermarkt-datasets, CC0).

Keeps the top players by peak market value, with their profile and their appearances folded into one row per
player per month (club, games, goals, assists, minutes, cards). Monthly rows let a card show a player's numbers
as they stood on match day, so nothing that happened later leaks into it.

    python scripts/build_player_db.py [--top 1000] [--since 2015]      -> data/player_db.json.gz
"""
import argparse
import csv
import gzip
import io
import json
import os
import unicodedata
import urllib.request
from collections import defaultdict

BASE = "https://pub-e682421888d945d684bcae8890b0ec20.r2.dev/data/"
ROOT = os.path.join(os.path.dirname(__file__), "..")


def table(name, cache):
    path = os.path.join(cache, f"{name}.csv.gz")
    if not os.path.exists(path):
        print(f"downloading {name}")
        urllib.request.urlretrieve(BASE + f"{name}.csv.gz", path)
    return csv.DictReader(io.TextIOWrapper(gzip.open(path), encoding="utf-8"))


def plain(s):
    return "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c)).lower().strip()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--top", type=int, default=3000)
    ap.add_argument("--since", type=int, default=2015)
    ap.add_argument("--cache", default=os.path.join(ROOT, ".cache", "transfermarkt"))
    a = ap.parse_args()
    os.makedirs(a.cache, exist_ok=True)

    players = [p for p in table("players", a.cache) if int(p["last_season"] or 0) >= a.since + 2]
    players.sort(key=lambda p: -int(float(p["highest_market_value_in_eur"] or 0)))
    keep = {p["player_id"]: p for p in players[: a.top]}
    clubs = {c["club_id"]: c["name"] for c in table("clubs", a.cache)}

    # player -> month -> [club, games, goals, assists, minutes, yellows, reds]
    months = defaultdict(lambda: defaultdict(lambda: [None, 0, 0, 0, 0, 0, 0]))
    club_games = defaultdict(lambda: defaultdict(lambda: defaultdict(int)))
    for r in table("appearances", a.cache):
        pid = r["player_id"]
        if pid not in keep or int(r["date"][:4]) < a.since:
            continue
        ym = int(r["date"][:4] + r["date"][5:7])
        row = months[pid][ym]
        row[1] += 1
        row[2] += int(r["goals"] or 0)
        row[3] += int(r["assists"] or 0)
        row[4] += int(r["minutes_played"] or 0)
        row[5] += int(r["yellow_cards"] or 0)
        row[6] += int(r["red_cards"] or 0)
        club_games[pid][ym][r["player_club_id"]] += 1

    club_names, club_index = [], {}

    def club(cid):
        name = clubs.get(cid)
        if not name:
            return -1
        if name not in club_index:
            club_index[name] = len(club_names)
            club_names.append(name)
        return club_index[name]

    out = []
    for pid, p in keep.items():
        rows = []
        for ym in sorted(months[pid]):
            r = months[pid][ym]
            main_club = max(club_games[pid][ym].items(), key=lambda kv: kv[1])[0]
            rows.append([ym, club(main_club), *r[1:]])
        if not rows:
            continue
        out.append({
            "id": int(pid), "name": p["name"], "key": plain(p["name"]),
            "first": plain(p["first_name"] or ""), "last": plain(p["last_name"] or ""),
            "dob": p["date_of_birth"][:10] or None, "nat": p["country_of_citizenship"] or None,
            "height": int(float(p["height_in_cm"])) if p["height_in_cm"] else None, "foot": p["foot"] or None,
            "pos": p["position"] or None, "sub": p["sub_position"] or None,
            # [yyyymm, club index, games, goals, assists, minutes, yellows, reds]
            "m": rows,
        })
    path = os.path.join(ROOT, "data", "player_db.json.gz")
    body = json.dumps({"source": "Transfermarkt via transfermarkt-datasets (CC0)", "since": a.since, "clubs": club_names, "players": out},
                      ensure_ascii=False, separators=(",", ":"))
    with gzip.open(path, "wt", encoding="utf-8", compresslevel=9) as f:
        f.write(body)
    print(f"{len(out)} players, {sum(len(p['m']) for p in out)} monthly rows, {os.path.getsize(path) // 1024} KB -> {path}")


if __name__ == "__main__":
    main()
