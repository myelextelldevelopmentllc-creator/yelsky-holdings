"""Bounded, credential-free checks for the government series refresh."""
from datetime import date, datetime, timezone
import json
import os
from pathlib import Path
import re
from unittest import TestCase, mock

from scripts import source_refresh as feed
from scripts.publish_sources import validate


@mock.patch.dict(os.environ, {"BLS_API_KEY":"synthetic-sentinel"}, clear=True)
@mock.patch.object(feed, "TODAY", date(2026, 12, 19))
class OnlineLabor(TestCase):
    def setUp(self):
        self.rows = [{"seriesID":name, "data":[{"period":"M10", "year":"2026",
                      "value":"1" if metric in ("CPI", "PPI", "cityPower") else "0"}]}
                     for name, metric in feed.LABOR.items()]

    def run_sample(self):
        body = {"status":"REQUEST_SUCCEEDED","Results":{"series":self.rows}}
        with mock.patch.object(feed,"fetch",return_value=body) as request:
            result = feed.run("BLS")
        request.assert_called_once()
        self.assertEqual(request.call_args.args, ("https://api.bls.gov/publicAPI/v2/timeseries/data/",))
        sent = request.call_args.kwargs["body"]
        codes = set(sent["seriesid"])
        self.assertEqual(len(codes), 18)
        self.assertEqual({s for s in codes if s.startswith("JTS")},
                         {"JTS000000000000000"+k+u for k in ("JO","HI","TS","QU","LD","OS") for u in "LR"})
        self.assertEqual(sent["registrationkey"],"synthetic-sentinel")
        self.assertNotIn("synthetic-sentinel", json.dumps(result))
        return result

    def test_release_including_zero(self):
        status, data = self.run_sample()
        self.assertEqual(status,"series")
        self.assertEqual(data["otherSeparationsRate"], [("2026-10",0)])
        self.assertEqual(data["separations"], [("2026-10",0)])
        self.assertEqual(set(feed.JOLTS.values()) - data.keys(),set())

    def test_invalid_observations_isolated(self):
        for code,value,period in (("JOR","100.01","M10"),("TSL","-1","M10"),
                                  ("OSR","-","M10"),("HIR","5","M12")):
            row = next(r for r in self.rows if r["seriesID"].endswith(code))
            row["data"][0].update(value=value,period=period)
        status, data = self.run_sample()
        self.assertEqual(status,"check")
        self.assertEqual(set(feed.LABOR.values()) - data.keys(),
                         {"openingsRate","separations","otherSeparationsRate","hiresRate"})
        self.assertIn("CPI",data)
        self.rows.append(self.rows[3])
        self.assertEqual(self.run_sample(), ("schema",{}))

    def test_size_and_publish_contract(self):
        entries = {k:[[f"2026-0{i}",0.012345678912345678] for i in range(1,7)]
                   for k in feed.PUBLIC["BLS"]}
        report = {"checked":datetime.now(timezone.utc).isoformat(),
                  "sources":{name:"check" for name in [*feed.KEYS,"AISStream","GFW"]},
                  "series":entries}
        report["sources"]["BLS"]="series"
        # Enough daily observations to require truncation of older JOLTS points.
        for metric, value in (("wti", -37.63), ("brent", 100.11), ("t3m", -0.01)):
            entries[metric] = [[month + "-01", value] for month, _ in entries["payroll"]]
        self.assertGreater(len(json.dumps(report, separators=(",", ":"))), 4800)
        with self.assertRaisesRegex(ValueError, "Report size exceeded"):
            validate(report)
        packed = feed.encode_report(report)
        self.assertLessEqual(len(packed),4800)
        out=json.loads(packed)
        validate(out)
        self.assertEqual(set(out["series"]),set(entries))
        for key,values in out["series"].items():
            self.assertTrue(values)
            self.assertEqual(values,entries[key][-len(values):] if key in feed.JOLTS.values() else entries[key])
        with self.assertRaises(ValueError):
            feed.encode_report({**report,"padding":"x"*5000})

    def test_registered_workflow_wiring(self):
        workflow=(Path(__file__).resolve().parents[2]/".github/workflows/source-refresh.yml").read_text()
        references=re.findall(r"^\s+(\w+): \$\{\{ secrets\.(\w+) \}\}",workflow,re.M)
        keys=[k for v in feed.KEYS.values() for k in v.split()]
        self.assertEqual((len(feed.KEYS),len(set(keys))), (38,43))
        for key in keys:
            self.assertEqual([source for variable,source in references if variable==key], [key])
