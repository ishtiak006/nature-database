"""python -m collector [--source bwdb] [--param rainfall] [--limit 5]"""
import argparse
import sys
from datetime import datetime, timezone

from . import places, store
from .sources import SOURCES


def coord(v, lo, hi):
    try:
        x = float(v)
    except (TypeError, ValueError):
        return None
    return round(x, 5) if lo <= x <= hi else None


def entry(source, s):
    fields = SOURCES[source].PARAMETERS[s["param"]]["fields"]
    path = store.series_path(source, s["param"], s["id"])
    rows = store.merge_series(path, fields, s["rows"] or {})
    dates = sorted(rows)
    e = {
        "s": source, "p": s["param"], "id": s["id"], "name": s.get("name") or s.get("old_id") or s["id"],
        "river": s.get("river", ""), "dist": places.district(s.get("district")),
        "div": places.division(s.get("district")), "upz": s.get("upazila", ""),
        "lat": coord(s.get("lat"), 20, 27), "lon": coord(s.get("lon"), 87, 93.5),
        "note": ", ".join(x for x in (s.get("tidal"), s.get("status")) if x),
        # what the source says it holds
        "from": s.get("first"), "to": s.get("last"),
        # what is downloadable here
        "n": len(dates), "d0": dates[0] if dates else None, "d1": dates[-1] if dates else None,
    }
    if e["lat"] is None or e["lon"] is None:
        e["lat"] = e["lon"] = None
    return {k: v for k, v in e.items() if v not in ("", None)}


def main(argv=None):
    ap = argparse.ArgumentParser(prog="collector", description="Collect water data into docs/data")
    ap.add_argument("--source", choices=SOURCES, action="append")
    ap.add_argument("--param", action="append")
    ap.add_argument("--limit", type=int, help="only the first N stations of each parameter")
    a = ap.parse_args(argv)

    cat = store.load_catalog()
    stations = {(s["s"], s["p"], s["id"]): s for s in cat["stations"]}
    failed = False
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ")
    for sid in a.source or SOURCES:
        m = SOURCES[sid]
        info = {**m.INFO, "updated": cat["sources"].get(sid, {}).get("updated"),
                "parameters": {k: {x: y for x, y in p.items() if x[0] != "_"} for k, p in m.PARAMETERS.items()}}
        cat["sources"][sid] = info
        count = 0
        try:
            for s in m.collect(params=a.param, limit=a.limit):
                key = (sid, s["param"], s["id"])
                stations[key] = entry(sid, s)
                count += 1
            if count:
                info["updated"] = now
        except Exception as e:  # one broken site must not stop the others
            failed = True
            print(f"{sid}: stopped, {type(e).__name__}: {e}", file=sys.stderr)
    cat["updated"] = now
    cat["stations"] = [stations[k] for k in sorted(stations)]
    store.save_catalog(cat)
    print(f"{len(stations)} station records, {sum(s['n'] for s in stations.values())} values")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
