# Files from the National Water Resources Database

Put files saved from the NWRD Export Tool here (`.csv`, `.txt` or `.xlsx`) and push them.
The site picks them up by itself.

A file needs one header row and these columns, in any order:

| Column | Examples of accepted headers |
|---|---|
| Station | `Station ID`, `Station Code`, `Station Name` |
| Date | `Date` (day first: `31/12/1998`, `31-Dec-1998`, or `1998-12-31`) |
| Value | `Value`, `Water Level`, `Discharge`, `Rainfall` |

Optional: `River`, `District`, `Upazila`, `Latitude`, `Longitude`, `Parameter`.

Without a `Parameter` column, put the parameter in the file name, for example
`water_level_surma.csv` or `rainfall_sylhet.xlsx`.
