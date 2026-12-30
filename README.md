# Nature Database

Nature Database is a website to search, graph and download water data for stations across Bangladesh.

| Source | What it gives | How it arrives |
|---|---|---|
| [BWDB Hydrology](http://www.hydrology.bwdb.gov.bd/index.php) | Station lists and the newest month of water level, discharge, rainfall, evaporation, groundwater, salinity and sediment | Collected every Monday |
| [NWRD (WARPO)](http://202.53.173.184/nwrd/index.htm) | Older records | Export from NWRD, then add the file to [`imports/nwrd`](imports/nwrd) |

BWDB shows only the newest month of each station to the public and supplies older records on request.
Each run keeps what earlier runs collected, so the history here grows over time.

## Searching

Type any name, or narrow it: `district:Sylhet river:Surma type:rainfall`. The keys are `district`,
`division`, `river`, `station`, `area`, `upazila`, `id`, `type` and `source`.

## Running it yourself

```
pip install -r requirements.txt
python -m collector                              # everything, about 30 minutes
python -m collector --source bwdb --param rainfall
python -m http.server -d docs                    # then open http://localhost:8000
python -m unittest discover -s tests && node --test tests/*.test.js
```

## Adding a website

1. Copy the pattern described in `collector/sources/__init__.py` into a new file in that folder.
2. Add the module to `SOURCES` in the same file.

The website reads its sources, parameters and units from the data, so it needs no change.
