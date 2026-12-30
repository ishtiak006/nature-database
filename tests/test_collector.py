import tempfile
import unittest
from pathlib import Path

from collector import places, store
from collector.sources import SOURCES, bwdb_hydrology as b, nwrd_files as n

LIST = """<table><thead><tr><tr><th>SL No</th><th>Station ID</th><th>Station</th><th>River</th><th>Tidal Status</th>
<th>District</th><th>Upazila</th><th>Latitude</th><th>Longitude</th><th colspan=3>Data Available</th></tr>
<tr><th>First Date </th><th>Last Date</th><th>Missing Data Year</th></tr></tr></thead><tbody>
<tr><td>1</td><td>SW1</td><td>Bagerhat</td><td>Alaipur Khal</td><td>Tidal</td><td>Bagerhat</td><td>Bagerhat Sadar</td>
<td>22.6488</td><td>89.8037</td><td data-order='1959-04-01'>01-APR-1959</td><td>30-NOV-2026</td><td><button>x</button></td></tr></table>"""
VALUES = """<table><tr><th>Sl.</th><th>Date</th><th>High</th><th>Low</th></tr>
<tr><td>1</td><td> 31 May, 2026 </td><td> 12170.000 </td><td> -0.50 </td></tr>
<tr><td>2</td><td> 8 June, 2026 </td><td> </td><td> 10 </td></tr><tr><td>3</td><td>bad</td><td>1</td><td>2</td></tr></table>"""


class Bwdb(unittest.TestCase):
    def test_station_list(self):
        s, = b.parse_list(LIST)
        self.assertEqual((s["id"], s["name"], s["river"], s["district"], s["lat"], s["first"], s["last"]),
                         ("SW1", "Bagerhat", "Alaipur Khal", "Bagerhat", "22.6488", "1959-04-01", "2026-11-30"))

    def test_changed_layout_is_an_error(self):
        with self.assertRaises(ValueError):
            b.parse_list("<table><tr><td>1</td></tr></table>")

    def test_values(self):
        self.assertEqual(b.parse_values(VALUES, 2), {"2026-05-31": ["12170", "-0.5"], "2026-06-08": ["", "10"]})

    def test_number(self):
        self.assertEqual([b.number(x) for x in ("0.00", "100", "1,250.50", "-", "5.")], ["0", "100", "1250.5", "", ""])


class Store(unittest.TestCase):
    def test_merge_keeps_old_dates(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "a" / "x.csv"
            store.merge_series(p, ["value"], {"2026-01-02": ["2"], "2026-01-01": ["1"]})
            store.merge_series(p, ["value"], {"2026-01-02": ["9"], "2026-02-01": ["3"]})
            self.assertEqual(p.read_text(), "date,value\n2026-01-01,1\n2026-01-02,9\n2026-02-01,3\n")
            store.merge_series(p, ["value"], {})
            self.assertEqual(len(store.read_series(p)), 3)


class Nwrd(unittest.TestCase):
    def read(self, name, text):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / name
            p.write_text(text)
            self.log = []
            return n.parse_file(p, self.log.append)

    def test_csv(self):
        s, = self.read("water_level_surma.csv", "Exported\nStation ID,Station Name,Date,Water Level\n"
                       "SW267,Sylhet,03/04/1998,7.25\nSW267,Sylhet,04/04/1998,\n")
        self.assertEqual((s["id"], s["name"], s["param"], s["rows"]), ("SW267", "Sylhet", "water_level", {"1998-04-03": ["7.25"]}))
        self.assertIn("1 rows skipped", self.log[0])

    def test_tab_file_with_parameter_column(self):
        s = self.read("a.txt", "Station\tDate\tParameter\tValue\nA\t1-Jan-1990\tRainfall\t5\nA\t1-Jan-1990\tDischarge\t6\n")
        self.assertEqual({x["param"] for x in s}, {"rainfall", "discharge"})

    def test_no_header(self):
        self.assertEqual(self.read("rain.csv", "1,2,3\n"), [])
        self.assertIn("no header", self.log[0])


class Places(unittest.TestCase):
    def test_all_districts(self):
        self.assertEqual(len(places.DISTRICT_TO_DIVISION), 64)
        self.assertEqual(places.division("Barishal"), "Barisal")
        self.assertEqual(places.division("Sylhet"), "Sylhet")

    def test_sources_are_complete(self):
        for m in SOURCES.values():
            self.assertTrue(m.INFO["name"] and m.INFO["url"])
            for p in m.PARAMETERS.values():
                self.assertEqual(len(p["fields"]), len(p["names"]))


if __name__ == "__main__":
    unittest.main()
