"""Files the website reads.

docs/data/catalog.json                         sources, parameters, stations
docs/data/series/<source>/<param>/<id>.csv     date,<field>[,<field>...]

Series files only ever grow: new dates are added, a re-published date is updated,
and a date that the source no longer shows is kept.
"""
import csv
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "docs" / "data"


def safe_id(station_id):
    return re.sub(r"[^A-Za-z0-9._-]", "_", station_id)


def series_path(source, param, station_id, data=None):
    return (data or DATA) / "series" / source / param / f"{safe_id(station_id)}.csv"


def read_series(path):
    if not path.exists():
        return {}
    with path.open(newline="", encoding="utf-8") as f:
        rows = list(csv.reader(f))[1:]
    return {r[0]: r[1:] for r in rows if r}


def merge_series(path, fields, rows):
    """rows: {iso_date: [text values]}. Returns the merged dict; writes only on change."""
    old = read_series(path)
    new = {**old, **rows}
    if new and (new != old or not path.exists()):
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("w", newline="", encoding="utf-8") as f:
            w = csv.writer(f, lineterminator="\n")
            w.writerow(["date", *fields])
            for d in sorted(new):
                w.writerow([d, *new[d]])
    return new


def load_catalog(data=None):
    p = (data or DATA) / "catalog.json"
    if p.exists():
        return json.loads(p.read_text(encoding="utf-8"))
    return {"updated": None, "sources": {}, "stations": []}


def save_catalog(cat, data=None):
    p = (data or DATA) / "catalog.json"
    p.parent.mkdir(parents=True, exist_ok=True)
    head = {k: v for k, v in cat.items() if k != "stations"}
    body = ",\n".join(json.dumps(s, ensure_ascii=False, separators=(",", ":")) for s in cat["stations"])
    text = json.dumps(head, ensure_ascii=False)[:-1] + ', "stations": [\n' + body + "\n]}\n"
    p.write_text(text, encoding="utf-8")
