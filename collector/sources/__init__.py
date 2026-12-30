"""Every website is one module in this folder. To add one, copy the pattern:

    ID, INFO, PARAMETERS      describe the site and what it measures
    collect(log)              yields one dict per station and parameter:
        {"id", "param", "name", "river", "district", "upazila", "lat", "lon",
         "note", "first", "last", "rows": {"2026-11-01": ["0.24"], ...} or None}

then add the module to SOURCES. The website needs no change.
"""
from . import bwdb_hydrology, nwrd_files

SOURCES = {m.ID: m for m in (bwdb_hydrology, nwrd_files)}
