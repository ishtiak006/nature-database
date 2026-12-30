"""National Water Resources Database (WARPO / CEGIS), http://202.53.173.184/nwrd/

NWRD hands data out through its Export Tool, which needs a login. Save the exported
files (.csv, .txt, .xlsx) in imports/nwrd/ and this reads them.

Each file needs a header row with a station column, a date column and a value column.
Name the file after what it holds, for example water_level_surma.csv, or add a
"parameter" column. See imports/nwrd/README.md.
"""
import csv
import re
from datetime import date, datetime

from ..store import ROOT

ID = "nwrd"
FOLDER = ROOT / "imports" / "nwrd"
INFO = {
    "name": "NWRD (WARPO)",
    "url": "http://202.53.173.184/nwrd/index.htm",
    "note": "Historical records exported from the National Water Resources Database.",
}


def _p(label, unit, kind="line"):
    return {"label": label, "unit": unit, "fields": ["value"], "names": [label], "kind": kind}


PARAMETERS = {
    "water_level": _p("Water level", "m"),
    "discharge": _p("Discharge", "m³/s"),
    "rainfall": _p("Rainfall", "mm", "bars"),
    "evaporation": _p("Evaporation", "mm"),
    "groundwater": _p("Groundwater table", "m"),
    "salinity": _p("Salinity (EC)", "µmho/cm", "points"),
    "sediment": _p("Sediment", "", "points"),
}
GUESS = (("groundwater", r"ground|gw|well"), ("water_level", r"water.?level|\bwl\b|stage"),
         ("discharge", r"discharge|flow|\bq\b"), ("rainfall", r"rain|precip|\brf\b"),
         ("evaporation", r"evap"), ("salinity", r"salin|\bec\b"), ("sediment", r"sediment|sand"))
HEADERS = {
    "id": r"^(station|well|gauge|stn?)[ _.]*(id|code|no|number)?$|^id$",
    "name": r"^(station|well|stn)[ _.]*name$|^name$",
    "date": r"date|^day$|^time$",
    "value": r"^value$|^data$|water.?level|discharge|rainfall|evaporation|salinity|sediment|^wl$|^flow$|^reading$",
    "param": r"^param|^data.?type$",
    "river": r"^river", "district": r"^district", "upazila": r"^(upazila|thana)",
    "lat": r"^lat", "lon": r"^lon",
}


def guess_param(text):
    text = text.lower().replace("_", " ").replace("-", " ")
    return next((p for p, rx in GUESS if re.search(rx, text)), None)


def parse_date(v):
    if isinstance(v, (datetime, date)):
        return v.strftime("%Y-%m-%d")
    v = str(v or "").strip()
    # Day comes before month, as used in Bangladesh.
    for text in (v, v.split(" ")[0]):
        for f in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y", "%d-%b-%Y", "%d-%b-%y", "%d %B, %Y", "%Y/%m/%d"):
            try:
                return datetime.strptime(text, f).strftime("%Y-%m-%d")
            except ValueError:
                pass
    return None


def read_table(path):
    if path.suffix.lower() == ".xlsx":
        from openpyxl import load_workbook
        for ws in load_workbook(path, read_only=True, data_only=True):
            yield from ws.iter_rows(values_only=True)
        return
    text = path.read_bytes().decode("utf-8-sig", "replace")
    first = next((x for x in text.splitlines() if x.strip()), "")
    sep = max(",\t;|", key=first.count)
    yield from csv.reader(text.splitlines(), delimiter=sep)


def parse_file(path, log=print):
    cols, stations, skipped = None, {}, 0
    for row in read_table(path):
        cells = ["" if c is None else c for c in row]
        if cols is None:
            found = {}
            for i, h in enumerate(cells):
                for k, rx in HEADERS.items():
                    if k not in found and re.search(rx, str(h).strip().lower()):
                        found[k] = i
                        break
            if "date" in found and "value" in found and ("id" in found or "name" in found):
                cols, header = found, " ".join(map(str, cells))
            continue

        def get(k):
            return str(cells[cols[k]]).strip() if k in cols and cols[k] < len(cells) else ""

        d = parse_date(cells[cols["date"]] if cols["date"] < len(cells) else "")
        value = get("value").replace(",", "")
        param = guess_param(get("param")) or guess_param(path.stem) or guess_param(header)
        sid = get("id") or get("name")
        if not (d and sid and param and re.fullmatch(r"-?\d*\.?\d+(e-?\d+)?", value, re.I)):
            skipped += any(str(c).strip() for c in cells)
            continue
        s = stations.setdefault((param, sid), {
            "id": sid, "param": param, "name": get("name") or sid, "river": get("river"),
            "district": get("district"), "upazila": get("upazila"), "lat": get("lat"), "lon": get("lon"),
            "first": None, "last": None, "rows": {}})
        s["rows"][d] = [value]
    if cols is None:
        log(f"nwrd: {path.name} skipped, no header row with station, date and value columns")
    elif skipped:
        log(f"nwrd: {path.name}, {skipped} rows skipped (no readable date, station or number)")
    return list(stations.values())


def collect(log=print, params=None, limit=None):
    files = sorted(p for p in FOLDER.glob("*") if p.suffix.lower() in (".csv", ".txt", ".xlsx"))
    for path in files:
        for s in parse_file(path, log):
            if not params or s["param"] in params:
                yield s
    log(f"nwrd: {len(files)} files read")
