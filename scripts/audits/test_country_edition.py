"""Offline controls for the all-country WDI acquisition and recovery paths."""
from contextlib import redirect_stdout
from copy import deepcopy
from datetime import date
import io
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, mock
from zipfile import ZipFile

from scripts import world_indicators as wdi


GDP = "NY.GDP.MKTP.KD.ZG"
CPI = "FP.CPI.TOTL.ZG"
EDITION = "2026-12-16"


def page(code, count=100, updated=EDITION):
    fields = {"page": 1, "pages": 1, "total": count, "sourceid": "2", "lastupdated": updated}
    rows = [{"country": {"value": "Fixture " + str(i)},
             "countryiso3code": "A" + chr(65 + i // 26) + chr(65 + i % 26),
             "indicator": {"id": code}, "date": "2025", "value": i} for i in range(count)]
    return [fields, rows]


def csv_archive(updated=EDITION, years=None, last="", code=GDP):
    labels = years if years is not None else [str(n) for n in range(2016, 2026)]
    earlier = "1,2,3,4,0,6,7,8,9," if code == "SP.POP.TOTL" else "1,2,3,4,0,-6.5,7,8,9,"
    raw = io.BytesIO()
    with ZipFile(raw, "w") as archive:
        archive.writestr("API_" + code + "_DS2.csv",
                         f"Data Source,World Development Indicators\n\nLast Updated Date,{updated}\n\n"
                         "Country Name,Country Code,Indicator Name,Indicator Code," + ",".join(labels) +
                         "\nCanada,CAN,Indicator," + code + "," + earlier + last + "\n")
    return raw.getvalue()


class CountryEdition(TestCase):
    def setUp(self):
        self.enterContext(mock.patch.object(wdi, "TODAY", date(2026, 12, 25)))
        for target in ("fetch", "build_opener"):
            blocked = self.enterContext(mock.patch.object(wdi, target, side_effect=AssertionError))
            self.addCleanup(blocked.assert_not_called)

    def test_public_year_ends_before_a_canonical_source_edition(self):
        for bad in ("20261216", "2026-W51-3", "2026-02-29", "2026-12-26",
                    "2025-12-31", "2025-01-01", "2026-12-16T00:00:00Z", 20261216, None):
            for value in (None, 3):
                payload = page(GDP, 2, bad)
                payload[1][0]["date"] = "2024"
                payload[1][1]["value"] = value
                with self.subTest(updated=bad, value=value), self.assertRaises(ValueError):
                    wdi.normalize(payload, GDP)
        for last in ("", "-0.125"):
            _, rows = wdi.from_csv(csv_archive("2026-01-01", last=last), GDP)
            self.assertEqual(rows[-1]["value"], None if not last else -.125)
            with self.assertRaises(ValueError):
                wdi.from_csv(csv_archive("2025-12-31", last=last), GDP)

    def test_typed_metadata_and_observations(self):
        for field, bad in (("page", True), ("page", 1.1), ("pages", " 1"), ("total", 1.9),
                           ("total", "１"), ("sourceid", 2.0), ("sourceid", [2])):
            payload = page(GDP, 1)
            payload[0][field] = bad
            with self.subTest(field=field, bad=bad), self.assertRaises(ValueError):
                wdi.normalize(payload, GDP)
        for field, bad in (("country", None), ("countryiso3code", "usa"), ("countryiso3code", ["USA"]),
                           ("date", 2025), ("date", "2026"), ("date", "2015"),
                           ("indicator", {"id": CPI}), ("value", False), ("value", "1.2"),
                           ("value", float("nan")), ("value", 10**400)):
            payload = page(GDP, 2)
            payload[1][0][field] = bad
            with self.subTest(field=field, value=bad), self.assertRaises(ValueError):
                wdi.normalize(payload, GDP)
        clean = page(GDP, 2)
        meta = dict(clean[0], sourceid=2, page="1", pages="1", total="2", per_page="5000")
        self.assertEqual(wdi.normalize([meta, clean[1]], GDP), clean)
        with self.assertRaises(ValueError):
            wdi.normalize([dict(meta, per_page=1), clean[1]], GDP)

    def test_signed_rates_levels_missing_values_and_aggregates(self):
        for code, number in ((GDP, -54.402095426263), (CPI, 65374.0820842087),
                             ("BN.CAB.XOKA.GD.ZS", -57.1070048116682),
                             ("NE.TRD.GNFS.ZS", 412.177169924175), ("SL.UEM.TOTL.ZS", 100),
                             ("SP.POP.TOTL", 8216360214), ("TX.VAL.MRCH.CD.WT", 0)):
            sample = page(code, 2)
            sample[1][0].update(value=number, countryiso3code="WLD")
            sample[1][1].update(value=None, countryiso3code="USA")
            original = deepcopy(sample)
            self.assertEqual(wdi.normalize(sample, code), original)
            self.assertEqual(sample, original)
        for code, number in (("SP.POP.TOTL", 12.5), ("SL.UEM.TOTL.ZS", 100.001),
                             ("NE.TRD.GNFS.ZS", -1), (GDP, 1_000_001),
                             ("NY.GDP.PCAP.CD", -1), ("NY.GDP.MKTP.CD", -1)):
            sample = page(code, 2)
            sample[1][0]["value"] = number
            with self.subTest(code=code, number=number), self.assertRaises(ValueError):
                wdi.normalize(sample, code)

    def test_population_must_round_trip_as_a_whole_person(self):
        code = "SP.POP.TOTL"
        for number in (0, 8_216_360_214, 2**53 - 1):
            sample = page(code, 2)
            sample[1][0]["value"] = number
            self.assertEqual(wdi.normalize(sample, code), sample)
            data = wdi.from_csv(csv_archive(last=str(number), code=code), code)
            self.assertEqual(data[1][-1]["value"], number)
        for number in (2**53, 2**53 + 1, 10**17, float(2**53)):
            sample = page(code, 2)
            sample[1][0]["value"] = number
            with self.subTest(number=number), self.assertRaises(ValueError):
                wdi.normalize(sample, code)
        # Float conversion alone would round a fractional person up to one.
        for raw in ("0.99999999999999999", "9007199254740992", "1e17"):
            with self.subTest(raw=raw), self.assertRaises(ValueError):
                wdi.from_csv(csv_archive(last=raw, code=code), code)
        actual = wdi.from_csv(csv_archive(last="8216360214.00", code=code), code)
        self.assertEqual(actual[1][-1]["value"], 8_216_360_214)
        money = page("NY.GDP.MKTP.CD", 2)
        money[1][0]["value"] = 10**17
        self.assertEqual(wdi.normalize(money, "NY.GDP.MKTP.CD"), money)

    def test_unrepresentable_population_is_never_restored(self):
        cache = Path(self.enterContext(TemporaryDirectory())) / "previous.json"
        pages = [page(code) for code in wdi.INDICATORS]
        cache.write_text(json.dumps(pages))
        self.assertEqual(len(wdi.previous(cache)), len(pages))
        pages[wdi.INDICATORS.index("SP.POP.TOTL")][1][0]["value"] = 2**53
        cache.write_text(json.dumps(pages))
        self.assertEqual(wdi.previous(cache), {})

    def test_duplicate_rows_and_csv_years_are_not_resolved_by_input_order(self):
        for amount in (0, 1):
            candidate = page(CPI, 2)
            candidate[1][1] = dict(candidate[1][0], value=amount)
            with self.assertRaises(ValueError):
                wdi.normalize(candidate, CPI)
        labels = [str(n) for n in range(2016, 2026)] + ["2025"]
        with self.assertRaises(ValueError):
            wdi.from_csv(csv_archive(years=labels), GDP)
        for raw in ("1_000", "NaN", "1e-999", "Infinity"):
            with self.subTest(raw=raw), self.assertRaises(ValueError):
                wdi.from_csv(csv_archive(last=raw), GDP)

    def test_invalid_or_insufficient_refresh_preserves_the_last_good_cache(self):
        root = Path(self.enterContext(TemporaryDirectory()))
        current, backup = root / "site", root / "cache"
        baseline = [page(code) for code in wdi.INDICATORS]
        packed = json.dumps(baseline, indent=1)
        backup.write_text(packed)
        conflicting = page(GDP)
        conflicting[1][1] = dict(conflicting[1][0], value=7)
        for attempted in (None, conflicting, page(CPI), page(GDP, updated="20261217"),
                          page(GDP, updated="2026-12-15"), page(GDP, 99, "2026-12-20")):
            def supply(code):
                return attempted if code == GDP else None
            with self.subTest(available=bool(attempted)), mock.patch.object(
                    wdi, "collect", side_effect=supply), redirect_stdout(io.StringIO()):
                wdi.build(current, backup)
                self.assertEqual(json.loads(current.read_text()), baseline)
                self.assertEqual(backup.read_text(), packed)

        # A newer, complete page replaces exactly one indicator. The other
        # source dates must not be restamped by the cache refresh.
        replacement = page(GDP, updated="2026-12-21")
        replacement[1][0]["value"] = -1
        with mock.patch.object(wdi, "collect", side_effect=lambda k: replacement if k == GDP else None), \
                redirect_stdout(io.StringIO()):
            wdi.build(current, backup)
        expected = [replacement if code == GDP else page(code) for code in wdi.INDICATORS]
        self.assertEqual(json.loads(current.read_text()), expected)
        self.assertEqual(list(wdi.previous(backup).values()), expected)

    def test_thin_reports_are_not_recovery_copies(self):
        root = Path(self.enterContext(TemporaryDirectory()))
        current, backup = root / "site", root / "cache"
        with mock.patch.object(wdi, "collect", side_effect=lambda k: page(k, 1)), redirect_stdout(io.StringIO()):
            wdi.build(current, backup)
        self.assertEqual(len(json.loads(current.read_text())), len(wdi.INDICATORS))
        self.assertFalse(backup.exists())
        packed = json.dumps([page(code) for code in wdi.INDICATORS])
        for bad in (packed.replace('"page": 1', '"page": 2, "page": 1', 1),
                    packed.replace(EDITION, "20261216", 1), packed.replace(EDITION, "2026-09-01", 1)):
            backup.write_text(bad)
            self.assertEqual(wdi.previous(backup), {})

    def test_interrupted_replacement_preserves_the_existing_backup(self):
        root = Path(self.enterContext(TemporaryDirectory()))
        current, backup = root / "site", root / "cache"
        previous = json.dumps([page(code) for code in wdi.INDICATORS])
        backup.write_text(previous)
        replace = Path.replace

        def fail_backup(source, target):
            if target == backup:
                raise OSError("simulated storage failure")
            return replace(source, target)

        with mock.patch.object(wdi, "collect", side_effect=lambda k: page(k, updated="2026-12-17")), \
                mock.patch.object(Path, "replace", fail_backup), redirect_stdout(io.StringIO()):
            with self.assertRaises(OSError):
                wdi.build(current, backup)
        self.assertEqual(backup.read_text(), previous)
        self.assertEqual(set(root.iterdir()), {current, backup})


class PopulationJson(TestCase):
    """Use exact wire tokens, bypassing both network and float round trips."""

    def setUp(self):
        self.enterContext(mock.patch.object(wdi, "TODAY", date(2026, 12, 25)))
        self.opener = self.enterContext(mock.patch("scripts.source_refresh.build_opener"))
        self.response = self.opener.return_value.open.return_value.__enter__.return_value
        self.response.status = 200
        self.cache = Path(self.enterContext(TemporaryDirectory())) / "cache.json"

    def population(self, token):
        code = "SP.POP.TOTL"
        pages = [page(c) for c in wdi.INDICATORS]
        population = pages[wdi.INDICATORS.index(code)]
        population[1][0]["value"] = "persons"
        pages[0][1][0]["value"] = 15.25
        self.response.read.return_value = json.dumps(population).replace('"persons"', token).encode()
        self.cache.write_text(json.dumps(pages).replace('"persons"', token))
        return code

    def test_reject_fractional_person_even_if_json_would_round_it_to_an_integer(self):
        for text in ["0.99999999999999999", "9007199254740991.1", "1e-500", "-1e-500",
                     "9007199254740992", "1e9999999999999999999999"]:
            code = self.population(text)
            with self.subTest(source="API", text=text), self.assertRaises(ValueError):
                wdi.query(code)
            with self.subTest(source="recovery", text=text):
                self.assertEqual(wdi.previous(self.cache), {})

    def test_valid_counts_and_non_population_decimals_remain_json_numbers(self):
        for token, expected in [("0.00", 0), ("8.216360214e9", 8216360214),
                                ("9007199254740991.00", 2**53 - 1)]:
            code = self.population(token)
            current = wdi.query(code)
            saved = wdi.previous(self.cache)
            self.assertEqual(saved[code], current)
            self.assertEqual(json.loads(json.dumps(current))[1][0]["value"], expected)
            self.assertEqual(json.loads(json.dumps(saved))[wdi.INDICATORS[0]][1][0]["value"], 15.25)
