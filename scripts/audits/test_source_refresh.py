"""Run with python -m unittest scripts.audits.test_source_refresh."""
from contextlib import redirect_stdout
from datetime import date
import io
import json
import os
from unittest import TestCase, mock

from scripts import source_refresh as r


class Sources(TestCase):
    @mock.patch.dict(os.environ, {}, clear=True)
    def test_absent(self):
        with mock.patch.object(r,"fetch") as fetch:
            self.assertEqual(r.run("EIA"), ("absent", {}))
            os.environ["FINRA_CLIENT_ID"] = "only-one"
            self.assertEqual(r.run("FINRA"), ("absent", {}))
            fetch.assert_not_called()

    @mock.patch.dict(os.environ, {"BLS_API_KEY":"private", "FINNHUB_API_KEY":"private"})
    def test_redaction(self):
        with mock.patch.object(r,"fetch",side_effect=ValueError("secret")):
            self.assertEqual(r.run("BLS"), ("schema",{}))
        with mock.patch.object(r,"fetch",return_value={"c":1234.5, "t":50,"secret":"private"}):
            self.assertEqual(r.run("Finnhub"), ("sample",{}))

    def test_periods(self):
        for bad in [None, True, float("nan"), "Inf", "no", 9e18]:
            with self.assertRaises(ValueError):
                r.sample([("2024-03",bad)])
        for bad in ["2034-00", "2024-13", "secret"]:
            with self.assertRaises(ValueError):
                r.sample([(bad,123)])
        self.assertEqual(r.sample([("2024-02",3), ("2024-01","2")]),[("2024-01",2),("2024-02",3)])

    @mock.patch.dict(os.environ, {"BLS_API_KEY":"private"})
    def test_series(self):
        rows = [{"seriesID":key, "data":[{"year":"2025", "period":"M02", "value":"3.8",
                  "note":"private"}]} for key in r.LABOR]
        body = {"status":"REQUEST_SUCCEEDED", "Results":{"series":rows}}
        with mock.patch.object(r,"fetch",return_value=body):
            status, data = r.run("BLS")
            self.assertEqual(status, "series")
            self.assertEqual(data["unemployment"], [("2025-02",3.8)])
            self.assertNotIn("private",json.dumps(data))
            rows.pop()
            status, partial = r.run("BLS")
            self.assertEqual(status,"check")
            self.assertNotIn("PPI",partial)
            self.assertEqual(data["CPI"],partial["CPI"])
            rows[3]["data"][0]["value"]="-"
            self.assertNotIn("openings", r.run("BLS")[1])
            body["message"]=["Invalid registration key"]
            self.assertEqual(r.run("BLS"), ("schema",{}))

    def test_redirect_does_not_forward_auth(self):
        self.assertIsNone(r.NoRedirect().redirect_request(None, None, 302, "", {}, "https://example.org"))

    @mock.patch.dict(os.environ, {"CENSUS_API_KEY":"private"})
    def test_housing(self):
        data = [[*r.HOUSEHOLDS,"us"],["123","55000","380000","1100","55","1"]]
        with mock.patch.object(r,"fetch",return_value=data):
            status,rows = r.run("Census")
            self.assertEqual(status,"series")
            self.assertEqual(rows["rent"],[("2024",1100)])
            data[1][3]="-666666666"
            self.assertEqual(r.run("Census"),("schema",{}))

    def test_upload_fails_closed(self):
        from scripts.publish_sources import validate
        data = {"checked":r.datetime.now(r.timezone.utc).isoformat(),
                "sources":{name:"check" for name in [*r.KEYS,"AISStream","GFW"]},
                "series":{key:[["2025-01",1 if key in ("CPI","PPI","cityPower") else 0]]
                          for key in r.PUBLIC["BLS"]}}
        data["sources"]["BLS"]="series"
        validate(data)
        with self.assertRaises(ValueError):
            validate({**data, "checked":"2023-10-01T00:00:00+00:00"})
        with self.assertRaises(ValueError):
            validate({**data, "series":{**data["series"], "extra":[["2025-01",0]]}})
        with self.assertRaises(ValueError):
            validate({**data, "sources":{"BLS":"series"}})
        with self.assertRaises(ValueError):
            validate({**data,"sources":{**data["sources"], "BLS":"private account info"}})

    @mock.patch.dict(os.environ, {"FRED_API_KEY":"test"})
    def test_energy_and_rates(self):
        def observations(url,params):
            self.assertEqual(url,"https://api.stlouisfed.org/fred/series/observations")
            self.assertEqual(params["api_key"],"test")
            value = "2.3" if params["series_id"] == "M2SL" else "-2.3"
            return {"observations":[{"date":"2025-01-01","value":value},{"date":"2025-01-02","value":"."}]}
        with mock.patch.object(r,"fetch",side_effect=observations):
            status, data=r.run("FRED")
            self.assertEqual(status,"series")
            self.assertEqual(data["wti"],[("2025-01-01",-2.3)])
            self.assertEqual(data["m2"],[("2025-01",2.3)])
        for bad in ("2025-02-29","2099-01-01"):
            with mock.patch.object(r,"fetch",return_value={"observations":[{"date":bad,"value":"1"}]}):
                self.assertEqual(r.run("FRED"),("schema",{}))

    @mock.patch.dict(os.environ, {"EIA_API_KEY": "fixture-power"}, clear=True)
    @mock.patch.object(r, "TODAY", date(2026, 12, 19))
    def test_national_power_is_dated_residential_and_in_cents(self):
        row = {"stateid": "US", "sectorid": "RES", "period": "2026-09",
               "price": "18.17", "price-units": "cents per kilowatthour"}
        data = [dict(row, stateid="CA"), dict(row, sectorid="IND"), row,
                dict(row, period="2026-10", price=""), dict(row, period="2026-11", price=None),
                dict(row, period="2026-08", price=18.16)]
        with mock.patch.object(r, "fetch", return_value={"response": {"data": data}}) as fetch:
            self.assertEqual(r.run("EIA"), ("series", {"power": [("2026-08", 18.16), ("2026-09", 18.17)]}))
            url, params = fetch.call_args.args
            self.assertEqual(url, "https://api.eia.gov/v2/electricity/retail-sales/data/")
            self.assertEqual(params["api_key"], "fixture-power")
            self.assertEqual(params["facets[sectorid][]"], "RES")
            self.assertEqual(params["facets[stateid][]"], "US")

    @mock.patch.dict(os.environ, {"EIA_API_KEY": "fixture-power"}, clear=True)
    @mock.patch.object(r, "TODAY", date(2026, 12, 19))
    def test_invalid_national_power_cannot_be_published(self):
        row = {"stateid": "US", "sectorid": "RES", "period": "2026-09",
               "price": "18.17", "price-units": "cents per kilowatthour"}
        data = []
        with mock.patch.object(r, "fetch", return_value={"response": {"data": data}}):
            for changed in ({"price": -1}, {"price": "0"}, {"price": "1,8"}, {"price": "1e2"},
                            {"price": False}, {"price": 1000}, {"price-units": "USD per MWh"}, {"price-units": None},
                            {"period": "2027-01"}, {"period": "2025-12"}, {"period": "2026-13"}):
                with self.subTest(change=changed):
                    data[:] = [row | changed]
                    self.assertEqual(r.run("EIA"), ("schema", {}))
            data[:] = [row, row]
            self.assertEqual(r.run("EIA"), ("schema", {}))

    @mock.patch.dict(os.environ, {"WTO_API_KEY": "fixture-trade"}, clear=True)
    def test_wto_descriptor_does_not_publish_data_or_credentials(self):
        with mock.patch.object(r, "fetch", return_value=[{"code": "ITS_MTV_AX"}]) as fetch:
            self.assertEqual(r.run("WTO"), ("metadata", {}))
            fetch.assert_called_once_with("https://api.wto.org/timeseries/v1/indicators",
                {"i": "ITS_MTV_AX", "lang": "1"}, {"Ocp-Apim-Subscription-Key": "fixture-trade"})
            fetch.return_value = [{"code": "other"}]
            self.assertEqual(r.run("WTO"), ("check", {}))

    @mock.patch.dict(os.environ, {"EIA_API_KEY": "fixture-power", "WTO_API_KEY": "fixture-trade"}, clear=True)
    def test_agency_outages_leave_no_series_or_sensitive_error_text(self):
        for name, code, body, kind in (("EIA", 403, b"<html>gateway</html>", "gateway page"),
                                       ("WTO", 400, b"bad parameter", "unspecified"),
                                       ("WTO", 500, b"service unavailable", "unspecified"),
                                       ("WTO", 401, b"invalid subscription key", "key rejected")):
            error = r.HTTPError("https://example.org/?key=fixture-power", code, "fixture-trade",
                                {}, io.BytesIO(body + b" fixture-trade"))
            with mock.patch.object(r, "fetch", side_effect=error), redirect_stdout(io.StringIO()) as output:
                self.assertEqual(r.run(name), (str(code), {}))
                self.assertEqual(output.getvalue().strip(), f"HTTP diagnostic {name} {code} {kind}")
