"""Clean the OCR output and turn it into a highlight <-> match clock map.

Inside one cut the clock gains 1s per second of video, so (clock - videoT) is constant.
Each run of frames sharing that offset is a live segment. Frames with no clock are
replays or close-ups and belong to the live segment before them.
"""
import json
from statistics import median

from extract_frames import FPS, ROOT

STEP = 1 / FPS
OV = json.loads((ROOT / "data" / "overrides.json").read_text())


def period_of(clock: float, stoppage: bool) -> int:
    if clock < 45 * 60:
        return 1
    if clock < 90 * 60 or (stoppage and clock < 105 * 60):
        return 2
    return 3 if clock < 105 * 60 else 4


def main() -> None:
    rows = json.loads((ROOT / ".cache" / "clock_raw.json").read_text())
    # Frozen 90:00 with an unreadable stoppage box is a misread: drop it, the run around it fills in.
    reads = []
    for r in rows:
        c = r["clock"]
        if c is None:
            continue
        frozen = c in (45 * 60, 90 * 60, 105 * 60, 120 * 60)
        if frozen and r["added"] is None:
            continue
        reads.append((r["videoT"], c + (r["added"] or 0), r["added"] is not None))

    plates = {r["videoT"] for r in rows if r.get("plate")}
    runs: list[list[tuple]] = []
    for read in reads:
        off = read[1] - read[0]
        if runs:
            prev = runs[-1]
            prev_off = median(x[1] - x[0] for x in prev)
            gap = [t for t in _between(prev[-1][0], read[0]) if t not in plates]
            if abs(off - prev_off) <= 2 and not gap:
                prev.append(read)
                continue
        runs.append([read])

    # A lone frame that disagrees with its neighbours is a misread.
    runs = [r for r in runs if len(r) >= 2]
    live = []
    for run in runs:
        # floor() on the broadcast clock means the true offset is the top of the range
        off = median(x[1] - x[0] for x in run) + 0.25
        start, end = run[0][0], run[-1][0] + STEP
        # stretch across plate frames we could not read
        while start - STEP in plates and not any(l["videoEnd"] > start - STEP for l in live):
            start -= STEP
        while end in plates and end < run[-1][0] + 8 and not any(r[0][0] <= end < r[-1][0] for r in runs if r is not run):
            end += STEP
        live.append({"videoStart": start, "videoEnd": end, "period": period_of(run[0][1], run[0][2]),
                     "clockStart": round(start + off, 2), "clockEnd": round(end + off, 2), "kind": "live"})

    segs, cursor = [], 0.0
    duration = rows[-1]["videoT"] + STEP
    for s in live + [None]:
        stop = s["videoStart"] if s else duration
        if stop - cursor > 0.01:
            last = segs[-1] if segs else None
            segs.append({"videoStart": cursor, "videoEnd": stop, "kind": "replay" if last else "intro",
                         "period": last["period"] if last else 1,
                         "clockStart": last["clockEnd"] if last else 0, "clockEnd": last["clockEnd"] if last else 0})
        if s:
            segs.append(s)
            cursor = s["videoEnd"]

    # Hand-made segments (the shootout and the celebrations have no clock) replace whatever they overlap.
    for m in OV.get("segments", []):
        kept = []
        for s in segs:
            if s["videoEnd"] <= m["videoStart"] or s["videoStart"] >= m["videoEnd"]:
                kept.append(s)
            elif s["videoStart"] < m["videoStart"]:
                kept.append({**s, "videoEnd": m["videoStart"]})
        segs = sorted(kept + [m], key=lambda s: s["videoStart"])
    for i, s in enumerate(segs):
        s["id"] = f"s{i:02d}"
    (ROOT / "data" / "segments.json").write_text(json.dumps(segs, indent=1))
    f = lambda c: f"{int(c)//60}:{int(c)%60:02d}"
    for s in segs:
        print(s["id"], s["kind"], s["videoStart"], s["videoEnd"], "P%d" % s["period"], f(s["clockStart"]), f(s["clockEnd"]))


def _between(a: float, b: float) -> list[float]:
    out, t = [], a + STEP
    while t < b:
        out.append(t)
        t += STEP
    return out


if __name__ == "__main__":
    main()
