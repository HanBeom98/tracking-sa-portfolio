"""Local-only reference calculation. Does not import application code.

Calibration is corroborated by the official replayM.06c3ed67.js getPosX/Y.
Decimal arithmetic and grouped raw records are independent of JS rendering.
Original replay files and the transient reference output must not be published.
"""
import hashlib
import json
import sys
from collections import defaultdict
from decimal import Decimal as D
from pathlib import Path


def reference(path):
    data = Path(path).read_bytes()
    if len(data) > 20 * 1024 * 1024:
        raise ValueError("Reference input exceeds 20 MiB")
    info = json.loads(data, parse_float=D)["replay_info"]
    summary = info["replayMatchSummaryInfo"]
    extent = abs(D(summary["fBottom"]) - D(summary["fTop"]))
    west = D(summary["fLeft"]) - D(summary["fCLeft"])
    north = extent + D(summary["fBottom"]) - D(summary["fCTop"])

    def position(x, y):
        if x is None or y is None:
            return None
        xy = ((D(x) - west) * 1000 / extent, (north - D(y)) * 1000 / extent)
        return xy if all(0 <= v <= 1000 for v in xy) else None

    checks, bombs, throws, deaths = [], [], [], []
    raw_count = conflicts = interpolated = 0
    for r in info["replayRoundInfo"]:
        no = r["no"]
        kills = defaultdict(list)
        for e in r.get("replayAttackInfo", []):
            if e["eventType"] == 0:
                key = (str(e["victimNexonSN"]), e["timeStamp"] * 100)
                kills[key].append(position(e.get("victimPosX"), e.get("victimPosY")))
                deaths.append([no, key[0], key[1]])
        for c in r["replayCharacterInfo"]:
            player = str(c["nexonSN"])
            groups = defaultdict(list)
            for e in c["replayCharacterStateInfo"]:
                raw_count += 1
                groups[e["timeStamp"] * 100].append(e)
            timeline = {}
            for t, records in groups.items():
                unique = {(e["state"], e["posX"], e["posY"]) for e in records}
                if len(unique) > 1:
                    conflicts += 1
                candidates = unique
                if len(unique) > 1 and (player, t) in kills:
                    candidates = {p for p in unique if p[0] == 2}
                value = None
                if len(candidates) == 1:
                    state, x, y = next(iter(candidates))
                    xy = position(x, y)
                    angles = {((D(e["degree"]) % 360) + 360) % 360
                              if e.get("degree") is not None else None
                              for e in records if (e["state"], e["posX"], e["posY"]) == (state, x, y)}
                    angle = next(iter(angles)) if len(angles) == 1 and state == 1 else None
                    if xy and state in (1, 2):
                        value = [state, *xy, angle]
                timeline[t] = value
            for (victim, t), positions in kills.items():
                if victim != player or (timeline.get(t) and timeline[t][0] == 2):
                    continue
                xy = positions[0] if all(p == positions[0] for p in positions) else None
                timeline[t] = [2, *xy, None] if xy else None
            ordered = sorted(timeline.items())
            departures = [e["timeStamp"] * 100 for e in c["replayCharacterStateInfo"] if e["state"] == 3]
            if departures:
                first_departure = min(departures)
                ordered = [(t, value if t < first_departure else None) for t, value in ordered]
            for t, value in ordered:
                checks.append([no, player, t, value])
            for (t0, a), (t1, b) in zip(ordered, ordered[1:]):
                if not a or not b or a[0] != 1 or b[0] != 1 or t1 - t0 > 2000:
                    continue
                angle = None
                if a[3] is not None and b[3] is not None:
                    delta = (b[3] - a[3] + 540) % 360 - 180
                    angle = (a[3] + delta / 2 + 360) % 360
                checks.append([no, player, (t0 + t1) / 2, [1, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, angle]])
                interpolated += 1
        by_time = defaultdict(list)
        for b in r.get("replayBombInfo", []):
            by_time[b["timeStamp"] * 100].append(b)
        for t, events in sorted(by_time.items()):
            state = ["planted", "exploded", "defused", "dropped"][events[0]["bombEventType"]] if len(events) == 1 else "unknown"
            bombs.append([no, t, state])
        for e in r.get("replayThrowWeaponEventInfo", []):
            xy = position(e.get("posX"), e.get("posY"))
            start = position(e.get("firePosX"), e.get("firePosY"))
            if start and xy:
                throws.append([no, e["timeStamp"] * 100, *xy, bool(e["bExplode"])])
    return {"file": Path(path).name, "sha256": hashlib.sha256(data).hexdigest(),
            "bytes": len(data), "mapID": summary["mapID"], "rounds": len(info["replayRoundInfo"]),
            "rawSamples": raw_count, "conflicts": conflicts, "interpolatedChecks": interpolated,
            "checks": checks, "bombs": bombs, "throws": throws, "deaths": deaths}


if __name__ == "__main__":
    json.dump([reference(p) for p in sys.argv[1:]], sys.stdout,
              default=lambda value: float(value) if isinstance(value, D) else str(value), separators=(",", ":"))
