"""Credential-free refresh and upload boundary tests using synthetic reports."""
from contextlib import redirect_stdout
from copy import deepcopy
from datetime import datetime, timedelta
import io
import json
import os
from unittest import TestCase, mock

from scripts import publish_sources as publisher, source_refresh as feed


@mock.patch.dict(os.environ, {}, clear=True)
class PublicSeriesIntegrity(TestCase):
    def setUp(self):
        # Validate just after midnight. A new day or month cannot backdate a receipt.
        self.receipt = datetime.fromisoformat("2026-11-30T23:59:00+00:00")
        self.clock = self.enterContext(mock.patch.object(publisher, "datetime", wraps=datetime))
        self.clock.now.return_value = self.receipt + timedelta(minutes=2)
        self.enterContext(mock.patch.object(feed, "TODAY", self.receipt.date()))
        for module in (publisher, feed):
            opener = self.enterContext(mock.patch.object(module, "build_opener", side_effect=AssertionError))
            self.addCleanup(opener.assert_not_called)
        sources = {name: "absent" for name in feed.KEYS}
        sources.update(AISStream="retiring", GFW="rights", WTO="metadata")
        sources.update(dict.fromkeys(feed.PUBLIC, "series"))
        series = {metric: [["2026-08", 1], ["2026-10", 2]] for metric in feed.PUBLIC["BLS"]}
        series.update({metric: [["2024-02-29", -1], ["2026-11-30", 0]] for metric in feed.PUBLIC["FRED"]})
        series.update({metric: [["2024", 1]] for metric in feed.PUBLIC["Census"]})
        series.update(gdp=[["2026Q3", -0.5]], cme=[["2026-11-29", 0]], power=[["2026-10", 18.4]],
                      m2=[["2026-10", 123]], payroll=[["2026-10", 0]], openingsRate=[["2026-10", 100]])
        self.report = {"checked": self.receipt.isoformat(), "sources": sources, "series": series}

    def test_public_allowlist_round_trip_preserves_values_gaps_and_provenance(self):
        before = deepcopy(self.report)
        publisher.validate(self.report)
        for metric, rows in self.report["series"].items():
            with self.subTest(metric=metric):
                raw = [(period, str(value)) for period, value in reversed(rows)]
                self.assertEqual(feed.sample(raw, metric=metric), [tuple(row) for row in rows])
        self.assertEqual(json.loads(feed.encode_report(self.report)), before)
        self.assertEqual(self.report, before)

    def test_bad_observations_fail_at_both_boundaries(self):
        for metric, period, value in (
            ("CPI", "2099-99", 1), ("CPI", "2027-01", 1), ("CPI", "2026-11", 1),
            ("CPI", "2026-00", 1), ("payroll", "2026-1", 2), ("payroll", "2026-13", 1),
            ("payroll", "2026-02-01", 1), ("openings", "2026Q2", 1), ("quits", "2026-11", 0),
            ("unemployment", "2026-10", 101), ("openingsRate", "2026-01", 100.01),
            ("CPI", "2026-01", 0), ("PPI", "2026-01", -1), ("cityPower", "2026-01", 0),
            ("earnings", "2026-01", -1), ("payroll", "2026-01", True), ("hires", "2026-01", -1),
            ("wti", "2026-11-31", 0), ("t2y", "2025-02-29", 2), ("gas", "2026-12-01", 4),
            ("brent", "2026-10", 1), ("m2", "2026-10-01", 1), ("m2", "2026-10", -1),
            ("gdp", "2026Q4", 1), ("gdp", "2026Q5", 1), ("gdp", "2026-03", 1),
            ("power", "2025-11", 1), ("power", "2026-10", 1000), ("power", "2026-10", 0),
            ("income", "2025", 1), ("home", "2024", -1), ("population", "2024", 2.5),
            ("cme", "2026-11-30", 1), ("cme", "2026-11-29", 1.5), ("cme", "2026-11-29", -1),
            ("CPI", "2026-10", float("nan")), ("wti", "2026-10-01", float("inf")),
            ("gdp", "2026Q3", 1e13), ("CPI", "20２６-01", 1),
        ):
            rows = [[period, value]]
            with self.subTest(metric=metric, period=period, value=value):
                with self.assertRaises(ValueError):
                    feed.sample(rows, metric=metric)
                with self.assertRaises(ValueError):
                    publisher.validate({**self.report, "series": {**self.report["series"], metric: rows}})

    def test_noncanonical_report_is_rejected_before_any_upload(self):
        for rows in (None, [], {}, [["2026-10"]], [["2026-10", 1, "extra"]], [[None, 1]],
                     [["2026-10", "1"]], [["2026-10", 1], ["2026-10", 2]],
                     [["2026-10", 1], ["2026-09", 2]], [[f"2026-0{i}", 1] for i in range(1, 8)]):
            self.report["series"]["CPI"] = rows
            with self.subTest(rows=rows), mock.patch.object(publisher.Path, "read_text",
                    return_value=json.dumps(self.report)), self.assertRaises(ValueError):
                publisher.publish()

    def test_no_future_stale_or_malformed_receipts(self):
        for stamp in (None, "2026-11-30", "2026-11-30T23:59:00", "2026-11-30X23:59:00Z",
                      "2026-11-31T00:00:00Z", "2026-11-30T23:40:59Z", "2026-12-01T00:01:01Z"):
            with self.subTest(stamp=stamp), self.assertRaises(ValueError):
                publisher.validate({**self.report, "checked": stamp})
        publisher.validate({**self.report, "checked": "2026-11-30T23:41:00Z"})

    def test_receipt_controls_completed_quarters_and_acs_release(self):
        for day, valid in (("2026-01-28", False), ("2026-01-29", True)):
            with self.subTest(day=day):
                stamp = datetime.fromisoformat(day + "T20:00:00Z")
                self.clock.now.return_value = stamp
                series = {metric: [["2025-12", 1]] for metric in feed.PUBLIC["BLS"]}
                series.update({metric: [["2024", 1]] for metric in feed.PUBLIC["Census"]})
                series["gdp"] = [["2025Q4", -1]]
                sources = {**self.report["sources"], "FRED": "absent", "DONKI": "absent", "EIA": "403"}
                report = {"checked": stamp.isoformat(), "sources": sources, "series": series}
                if valid:
                    publisher.validate(report)
                else:
                    with self.assertRaises(ValueError):
                        publisher.validate(report)
                    sources["Census"] = "absent"
                    for metric in feed.PUBLIC["Census"]:
                        del series[metric]
                    publisher.validate(report)
                series["gdp"] = [["2026Q1", -1]]
                with self.assertRaises(ValueError):
                    publisher.validate(report)

    def test_partial_series_require_core_and_their_actual_provider(self):
        sources, series = self.report["sources"], self.report["series"]
        sources.update(BLS="check", FRED="check", EIA="403", WTO="400")
        for metric in ("power", "t2y", "earnings"):
            del series[metric]
        publisher.validate(self.report)
        for key in ("CPI", "payroll", "unemployment"):
            with self.subTest(key=key), self.assertRaises(ValueError):
                publisher.validate({**self.report, "series": {k: v for k, v in series.items() if k != key}})
        for name, status in (("BLS", "series"), ("FRED", "absent"), ("WTO", "series"), ("EIA", "series")):
            with self.subTest(name=name), self.assertRaises(ValueError):
                publisher.validate({**self.report, "sources": {**sources, name: status}})

    def test_bls_malformed_series_isolated_and_annual_average_skipped(self):
        rows = [{"seriesID": code, "data": [
            {"year": "2026", "period": "M13", "value": "888"},
            {"year": "2026", "period": "M10", "value": "2"},
            {"year": "2026", "period": "M09", "value": "-"},
            {"year": "2026", "period": "M08", "value": "1"}]} for code in feed.LABOR]
        by_metric = {feed.LABOR[r["seriesID"]]: r["data"] for r in rows}
        by_metric["quits"][1]["period"] = "M14"
        by_metric["layoffs"][1]["period"] = "M08"
        by_metric["PPI"][1]["value"] = "1,2"
        by_metric["payroll"][1]["value"] = "1,234.5"
        result = {"status": "REQUEST_SUCCEEDED", "Results": {"series": rows}}
        with mock.patch.object(feed, "fetch", return_value=result), redirect_stdout(io.StringIO()):
            labor = feed.public("BLS", "fixture")
            self.assertEqual(set(feed.PUBLIC["BLS"]) - labor.keys(), {"quits", "layoffs", "PPI"})
            self.assertEqual(labor["payroll"], [("2026-08", 1), ("2026-10", 1234.5)])
            self.report["sources"]["BLS"] = "check"
            self.report["series"] = labor
            for key in feed.PUBLIC.keys() - {"BLS"}:
                self.report["sources"][key] = "absent"
            publisher.validate(self.report)
            by_metric["CPI"][1]["period"] = "M11"
            self.report["series"] = feed.public("BLS", "fixture")
            with self.assertRaises(ValueError):
                publisher.validate(self.report)

    def test_provider_history_checked_before_six_point_limit(self):
        points = [(f"2026-{month:02d}", str(month)) for month in range(1, 10)]
        self.assertEqual(feed.sample(reversed(points), metric="CPI"),
                         [(period, float(value)) for period, value in points[-6:]])
        for invalid in (points[0], ("2025-12", "-1"), ("2025-13", "1"), ("2025-12", "1_000")):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                feed.sample(points + [invalid], metric="CPI")

    def test_fred_does_not_round_a_daily_date_to_an_m2_month(self):
        def response(url, params):
            date = "2026-10-02" if params["series_id"] == "M2SL" else "2026-11-30"
            return {"observations": [{"date": date, "value": "1.25"}]}

        with mock.patch.object(feed, "fetch", side_effect=response), redirect_stdout(io.StringIO()):
            rates = feed.public("FRED", "fixture")
        self.assertEqual(set(feed.PUBLIC["FRED"]) - rates.keys(), {"m2"})
        self.assertEqual(rates["wti"], [("2026-11-30", 1.25)])

    def test_daily_precision_and_scale_match_cards_without_a_move_threshold(self):
        day = "2026-11-30"
        def response(url, params):
            values = {"DGS10": "4.996", "DFF": "1000000000", "DHHNGSP": "1.001"}
            code = params["series_id"]
            if code == "M2SL":
                return {"observations": [{"date": "2026-10-01", "value": "23000.1"}]}
            return {"observations": [{"date": day, "value": values.get(code, "10.01")},
                                     {"date": "2026-11-29", "value": "-0.01"}]}

        with mock.patch.object(feed, "fetch", side_effect=response), redirect_stdout(io.StringIO()) as output:
            rates = feed.public("FRED", "fixture")
        self.assertEqual(set(feed.PUBLIC["FRED"]) - rates.keys(), {"t10y", "fedFunds", "gas"})
        self.assertEqual(rates["t2y"], [("2026-11-29", -0.01), (day, 10.01)])
        self.assertEqual(rates["wti"], rates["t2y"])
        self.assertIn("t10y DailyPrecisionError", output.getvalue())
        self.assertIn("fedFunds DailyRateScaleError", output.getvalue())
        self.assertNotIn("4.996", output.getvalue())
        for metric in feed.PUBLIC["FRED"]:
            if metric == "m2":
                continue
            invalid = [4.996, -4.996]
            if metric in feed.DAILY_RATES:
                invalid += [1e9, -1e9]
            for value in invalid:
                rows = [[day, value]]
                with self.subTest(metric=metric, value=value), self.assertRaises(ValueError):
                    publisher.validate({**self.report, "series": {**self.report["series"], metric: rows}})

    def test_fred_decimal_text_is_checked_before_binary_rounding(self):
        bad = {"DGS10": "1e-999", "DFF": "-1e-777", "DGS30": "100.00000000000000001",
               "DGS2": "4.850000000000000001", "DGS3MO": "-100." + "0" * 40 + "1",
               "DHHNGSP": "-0.010000000000000001", "DCOILBRENTEU": "1e-400"}

        def response(url, params):
            code = params["series_id"]
            if code == "M2SL":
                return {"observations": [{"date": "2026-10-01", "value": "23000.1"}]}
            return {"observations": [{"date": "2026-11-30", "value": bad.get(code, "-145.25")},
                                     {"date": "2026-11-29", "value": "."},
                                     {"date": "2026-11-28", "value": "0.01"}]}

        with mock.patch.object(feed, "fetch", side_effect=response), redirect_stdout(io.StringIO()) as output:
            values = feed.public("FRED", "fixture")
        self.assertEqual(values, {"wti": [("2026-11-28", 0.01), ("2026-11-30", -145.25)],
                                  "m2": [("2026-10", 23000.1)]})
        for code, raw in bad.items():
            reason = "DailyRateScaleError" if code in ("DGS30", "DGS3MO") else "DailyPrecisionError"
            self.assertIn(f"{feed.FRED[code]} {reason}", output.getvalue())
            self.assertNotIn(raw, output.getvalue())

    def test_economic_equivalents_and_adjacent_daily_limits(self):
        day = "2026-11-30"
        for metric in set(feed.PUBLIC["FRED"]) - {"m2"}:
            for raw, expected in (("-100.000", -100), ("1e2", 100), ("-1e-2", -0.01),
                                  ("0e-999", 0), ("4.850000000000000000", 4.85)):
                self.assertEqual(feed.sample([(day, raw)], metric=metric), [(day, expected)])
            for raw in ("1e-999999999999999999999", "1.99999999999999999999", "-0.0001"):
                with self.subTest(metric=metric, raw=raw), self.assertRaises(ValueError):
                    feed.sample([(day, raw)], metric=metric)
        for raw in ("100.000000000000000001", "-100.000000000000000001"):
            with self.assertRaises(feed.DailyRateScaleError):
                feed.sample([(day, raw)], metric="fedFunds")
        self.assertEqual(feed.sample([(day, "-1,200.00")], metric="wti"), [(day, -1200)])

    def test_eia_metadata_must_match_the_national_monthly_price(self):
        row = {"stateid": "US", "sectorid": "RES", "period": "2026-10",
               "price": "18.49", "price-units": "cents per kilowatthour"}
        response = {"frequency": "monthly", "dateFormat": "YYYY-MM", "data": [row]}
        with mock.patch.object(feed, "fetch", return_value={"response": response}) as fetch:
            self.assertEqual(feed.public("EIA", "fixture"), {"power": [("2026-10", 18.49)]})
            for change in ({"frequency": "annual"}, {"dateFormat": "YYYY"}, {"error": "fixture"}):
                fetch.return_value = {"response": {**response, **change}}
                with self.subTest(change=change), self.assertRaises(ValueError):
                    feed.public("EIA", "fixture")
