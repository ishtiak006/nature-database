"""BWDB Hydroinformatics and Flood Forecasting Circle, http://www.hydrology.bwdb.gov.bd

Reads the public station lists and the public "Hydrograph" tables. Those tables show
only the newest month held for a station. Older data is sold by BWDB on request and is
not touched here, so history builds up from repeated runs.
"""
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

import requests
from bs4 import BeautifulSoup

ID = "bwdb"
BASE = "http://hydrology.bwdb.gov.bd/includes/"
INFO = {
    "name": "BWDB Hydrology",
    "url": "http://www.hydrology.bwdb.gov.bd/index.php",
    "note": "Newest month published for each station. BWDB supplies older records on request.",
    "request_url": "http://www.hydrology.bwdb.gov.bd/index.php?pagetitle=online_data_manual&subid=131&id=245",
}


def _p(label, unit, lists, values=None, fields=("value",), names=None, key="station_id", kind="line"):
    return {"label": label, "unit": unit, "fields": list(fields), "names": names or [label],
            "kind": kind, "_list": lists, "_values": values, "_key": key}


PARAMETERS = {
    "water_level": _p("Water level", "m MSL", "water_level_data_table.php", "get_water_level_datatable.php"),
    "discharge": _p("Discharge", "m³/s", "discharge_data_table.php", "get_discharge_datatable.php", kind="points"),
    "rainfall": _p("Rainfall", "mm", "rainfall_data_table.php", "get_rainfall_datatable.php", kind="bars"),
    "evaporation": _p("Evaporation", "mm", "evaporation_data_table.php", "get_evaporation_datatable.php"),
    "groundwater": _p("Groundwater table", "m", "get_ground_water_weekly_data_table.php",
                      "get_ground_water_weekly_datatable.php", key="well_id"),
    "salinity": _p("Salinity (EC)", "µmho/cm", "salinity_data_table.php", "get_salinity_datatable.php",
                   fields=("high_tide", "low_tide"), names=["High tide", "Low tide"], kind="points"),
    "sediment": _p("Max sand concentration", "ppm", "sediment_data_table.php", "get_sediment_datatable.php",
                   kind="points"),
    "mdd": _p("Mean daily discharge", "m³/s", None, "get_mdd_datatable.php"),
    "water_level_auto": _p("Water level, automated", "m MSL", "water_level_auto_datatable.php"),
    "rainfall_auto": _p("Rainfall, automated", "mm", "rainfall_auto_datatable.php", kind="bars"),
    "water_quality": _p("Surface water quality", "", "surface_water_quality_data_table.php"),
    "climatology": _p("Climatology", "", "climatology_data_table.php"),
}

WORKERS = 8  # simultaneous requests, kept low out of courtesy to the site
_local = threading.local()


def _get(path, params=None):
    if not hasattr(_local, "s"):
        _local.s = requests.Session()
        _local.s.headers["User-Agent"] = "nature-database collector"
    for attempt in range(4):
        try:
            r = _local.s.get(BASE + path, params=params, timeout=60)
            # Some stations answer with status 500 and a complete table, on every try.
            if not (r.status_code == 500 and b"<td" in r.content):
                r.raise_for_status()
            return r.content.decode("utf-8", "replace")
        except requests.RequestException:
            if attempt == 3:
                raise
            time.sleep(3 * 2 ** attempt)


def iso(text):
    text = " ".join((text or "").split())
    for fmt in ("%d-%b-%Y", "%d %B, %Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(text.title() if "-" in text else text, fmt).strftime("%Y-%m-%d")
        except ValueError:
            pass
    return None


def _cells(html):
    for tr in BeautifulSoup(html, "lxml").find_all("tr"):
        yield tr, [" ".join(c.get_text(" ").split()) for c in tr.find_all(["td", "th"], recursive=False)]


COLUMNS = (("name", r"^station( name)?$"), ("id", r"^(station|well) id$"), ("river", r"^river"),
           ("tidal", r"^tidal"), ("district", r"^district"), ("upazila", r"^upazila"),
           ("lat", r"^latitude"), ("lon", r"^longitude"), ("old_id", r"^old well"), ("status", r"^note"))


def parse_list(html):
    """Station list page -> list of dicts. Columns are found by their header text."""
    where, out = None, []
    for tr, c in _cells(html):
        if where is None:
            found = {k: i for i, h in enumerate(c) for k, rx in COLUMNS if re.search(rx, h.lower())}
            if "id" in found and "district" in found:
                where = found
            continue
        if not c or not c[0].isdigit() or len(c) <= where["lon"]:
            continue
        s = {k: c[i] for k, i in where.items()}
        first = where["lon"] + 1
        s["first"], s["last"] = (iso(x) for x in (c[first:first + 2] + [None, None])[:2])
        out.append(s)
    if where is None:
        raise ValueError("station list layout has changed: no header row found")
    return out


def number(text):
    text = text.replace(",", "").strip()
    if not re.fullmatch(r"-?\d+(\.\d+)?|-?\.\d+", text):
        return ""
    return re.sub(r"\.$", "", re.sub(r"(\.\d*?)0+$", r"\1", text))


def parse_values(html, n):
    rows = {}
    for _, c in _cells(html):
        if len(c) >= 2 + n and c[0].isdigit():
            d, vals = iso(c[1]), [number(x) for x in c[2:2 + n]]
            if d and any(vals):
                rows[d] = vals
    return rows


def _mdd_stations(known):
    page = requests.get("http://hydrology.bwdb.gov.bd/index.php", timeout=60, params={
        "pagetitle": "mdd_data_view", "sub2": 415, "SUBID": 132, "id": 134})
    rivers = {o["value"]: o.get_text(strip=True)
              for o in BeautifulSoup(page.content, "lxml").select("#river_id option") if o.get("value")}
    if not known:
        for p in ("discharge", "water_level"):
            known.update({s["id"]: s for s in parse_list(_get(PARAMETERS[p]["_list"]))})
    out = []
    with ThreadPoolExecutor(WORKERS) as pool:
        pages = list(pool.map(lambda r: _get("get_river_based_station.php", {"data_type": "mdd", "river_id": r}),
                              rivers))
    for river, html in zip(rivers.values(), pages):
        for o in BeautifulSoup(html, "lxml").select("option"):
            if o.get("value"):
                s = dict(known.get(o["value"], {"id": o["value"], "river": river, "district": "", "upazila": "",
                                                "lat": "", "lon": "",
                                                "name": re.sub(r"\([^()]*\)$", "", o.get_text(strip=True))}))
                s["first"] = s["last"] = None
                out.append(s)
    return out


def collect(log=print, params=None, limit=None):
    known = {}
    for param, p in PARAMETERS.items():
        if params and param not in params:
            continue
        stations = parse_list(_get(p["_list"])) if p["_list"] else _mdd_stations(known)
        stations = list({s["id"]: s for s in stations if s["id"]}.values())
        for s in stations:
            known.setdefault(s["id"], s)
        stations = stations[:limit]
        failed = []

        def values(s):
            if not p["_values"]:
                return None
            try:
                return parse_values(_get(p["_values"], {p["_key"]: s["id"]}), len(p["fields"]))
            except requests.RequestException as e:
                failed.append(f'{s["id"]}: {type(e).__name__}')
                return {}

        with ThreadPoolExecutor(WORKERS) as pool:
            for s, rows in zip(stations, pool.map(values, stations)):
                yield {**s, "param": param, "rows": rows}
        log(f"{ID}/{param}: {len(stations)} stations, {len(failed)} failed {failed[:5]}")
        if stations and len(failed) > len(stations) / 2:
            raise RuntimeError(f"{param}: most requests failed")
