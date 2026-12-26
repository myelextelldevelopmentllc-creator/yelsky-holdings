"""Offline agency boundary tests. Never authorize a network request."""
from contextlib import redirect_stdout
from datetime import date
import io
import os
from unittest import TestCase, mock

from scripts import source_refresh as feed


POINT = {"stateid": "US", "stateDescription": "United States", "sectorid": "RES",
         "sectorName": "residential", "price-units": "cents per kilowatthour",
         "period": "2026-09", "price": "18.17"}
DESCRIPTOR = {"code": "ITS_MTV_AX"}


def response(*points):
    return {"response": {"frequency": "monthly", "dateFormat": "YYYY-MM", "data": list(points)}}


@mock.patch.dict(os.environ, {"WTO_API_KEY": "fixture-only", "EIA_API_KEY": "fixture-only"}, clear=True)
@mock.patch.object(feed, "TODAY", date(2026, 12, 26))
class AgencyReconciliation(TestCase):
    def setUp(self):
        self.opener = self.enterContext(mock.patch.object(feed, "build_opener", side_effect=AssertionError))
        self.addCleanup(self.opener.assert_not_called)

    def probe(self, source, payload, expected="schema", series=None):
        log = io.StringIO()
        with mock.patch.object(feed, "fetch", return_value=payload) as get, redirect_stdout(log):
            self.assertEqual(feed.run(source), (expected, series or {}))
            get.assert_called_once()
        for private in ("fixture-only", "DETAILS", "api_key", "Subscription-Key"):
            self.assertNotIn(private, log.getvalue())

    def test_scopes_and_completed_month(self):
        for state in ("United States", "U.S. Total", "US"):
            self.probe("EIA", response(POINT | {"stateDescription": state},
                                        POINT | {"stateid": "WA"}, POINT | {"sectorid": "IND"},
                                        POINT | {"period": "2026-11", "price": None}),
                       "series", {"power": [("2026-09", 18.17)]})
        for name, bad in (("stateDescription", "Georgia"), ("stateDescription", ["United States"]),
                          ("stateid", ["US"]), ("sectorName", "industrial"), ("sectorid", ["RES"]),
                          ("Price", None), ("period", "2026-12"), ("PERIOD", "2026-09"),
                          ("period", "2026-13"), ("price", [18.17]), ("sectorName", None)):
            with self.subTest(field=name):
                self.probe("EIA", response(POINT | {name: bad}))

    def test_december_table_replay_uses_residential_column(self):
        # EIA Table 5.3, issued Dec 22, 2026. Reconstructed transport
        # envelope only. The published observations are actual USD cents/kWh.
        amounts = [18.60, 18.86, 18.44, 18.35, 18.31, 18.16, 18.17, 18.64]
        rows = [POINT | {"period": f"2026-{month:02}", "price": format(amount, ".2f")}
                for month, amount in enumerate(amounts, start=3)]
        self.probe("EIA", response(*reversed(rows)), "series",
                   {"power": [("2026-05", 18.44), ("2026-06", 18.35), ("2026-07", 18.31),
                              ("2026-08", 18.16), ("2026-09", 18.17), ("2026-10", 18.64)]})
        with mock.patch.object(feed, "TODAY", date(2026, 10, 30)):
            self.probe("EIA", response(*rows))

    def test_ambiguous_rows_are_not_truncated_or_silently_dropped(self):
        for other in (POINT, POINT | {"price": None}, POINT | {"price": "18.00"},
                      POINT | {"price": ""}, POINT | {"price": None, "period": "2027-01"},
                      POINT | {"stateid": ["US"]}, POINT | {"sectorid": ["RES"]}, [], None):
            self.probe("EIA", response(POINT, other))
            self.probe("EIA", response(other, POINT))
        points = [POINT | {"period": f"2026-{i:02}"} for i in range(1, 10)]
        self.probe("EIA", response(*points))
        self.probe("EIA", response(*reversed(points[1:])), "series",
                   {"power": [(r["period"], 18.17) for r in points[-6:]]})

    def test_no_agency_body_or_error_is_returned(self):
        good = response(POINT)
        for error in ("error", "errors", "Error", "ERROR", "Errors", "eRrOrS"):
            self.probe("EIA", good | {error: "DETAILS"})
            self.probe("EIA", {"response": good["response"] | {error: "DETAILS"}})
            self.probe("EIA", response(POINT | {error: False}))
            self.probe("WTO", [DESCRIPTOR, {"code": "other", error: "DETAILS"}])
            self.probe("WTO", [DESCRIPTOR | {error: False}])
        for key in ("Frequency", "dateformat", "DATA"):
            self.probe("EIA", {"response": good["response"] | {key: "annual"}})
        self.probe("EIA", good | {"Response": good["response"]})

    def test_only_one_unambiguous_descriptor_can_report_metadata(self):
        self.probe("WTO", [DESCRIPTOR], "metadata")
        self.probe("WTO", [{"code": "other"}, DESCRIPTOR], "metadata")
        self.probe("WTO", [], "check")
        self.probe("WTO", [{"code": "other"}], "check")
        for other in (DESCRIPTOR, {}, False, None, [], {"code": ["ITS_MTV_AX"]},
                      {"code": "other", "Code": "ITS_MTV_AX"}, {"code": ""}):
            self.probe("WTO", [DESCRIPTOR, other])
            self.probe("WTO", [other, DESCRIPTOR])
        self.probe("WTO", {"Dataset": [DESCRIPTOR]})


class AgencyTransport(TestCase):
    def test_duplicate_json_members_are_rejected_before_selection(self):
        for url, payload in (
                ("https://api.eia.gov/v2/electricity/retail-sales/data/",
                 b'{"response":{"data":[{"price":"17","price":"19"}]}}'),
                ("https://api.wto.org/timeseries/v1/indicators",
                 b'[{"code":"other","code":"ITS_MTV_AX"}]')):
            with mock.patch.object(feed, "build_opener") as make:
                reply = make.return_value.open.return_value.__enter__.return_value
                reply.status = 200
                reply.read.return_value = payload
                with self.assertRaisesRegex(ValueError, "^Duplicate agency field$"):
                    feed.fetch(url, {"lang": "1"})
                make.return_value.open.assert_called_once()
                reply.read.assert_called_once_with(2097153)
