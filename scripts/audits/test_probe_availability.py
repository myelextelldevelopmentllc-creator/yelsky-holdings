"""The health check keeps strictly optional, private diagnostics."""
from contextlib import redirect_stdout
from io import BytesIO, StringIO
import json
import os
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

from scripts import source_refresh as feed
from scripts.publish_sources import validate


class ProbeAvailability(unittest.TestCase):
    def setUp(self):
        self.status = {name: "absent" for name in feed.KEYS}
        self.status.update(BLS="series", GFW="rights", AISStream="retiring", EIA="403", WTO="400")
        self.durations = [22 if name in ("BLS", "EIA", "WTO") else None for name in sorted(self.status)]
        self.legacy = {"checked": feed.datetime.now(feed.timezone.utc).isoformat(),
                       "sources": self.status,
                       "series": {name: [["2025-01", 1]] for name in feed.PUBLIC["BLS"]}}
        self.report = {**self.legacy, "issues": {"EIA": "gateway"}, "elapsed_ms": self.durations}

    def test_refresh_measures_each_enabled_check_once_in_sorted_order(self):
        def measure(name):
            return self.status[name], {}, None if self.status[name] == "absent" else list(feed.KEYS).index(name), (
                {"EIA":"gateway"} if name == "EIA" else {})
        with patch.object(feed, "measure", side_effect=measure) as observed, redirect_stdout(StringIO()):
            result = feed.refresh()
        self.assertCountEqual((call.args[0] for call in observed.call_args_list), feed.KEYS.keys())
        self.assertEqual(result["issues"], {"EIA": "gateway"})
        self.assertEqual(len(result["elapsed_ms"]), len(feed.KEYS) + 2)
        for name, elapsed in zip(sorted(result["sources"]), result["elapsed_ms"]):
            self.assertEqual(elapsed, list(feed.KEYS).index(name) if name in ("BLS", "EIA", "WTO") else None)

    def test_bounded_timer_and_no_probe(self):
        for start, end, status, expected in (
            (0, 7999999, "sample", 7), (0, 99999, "metadata", 0),
            (0, 600001000000, "network", None), (100, 0, "auth", None), (0, 8900000, "absent", None)
        ):
            with self.subTest(status=status), patch.object(feed.time, "monotonic_ns", side_effect=[start, end]), \
                    patch.object(feed, "run", return_value=(status, {})) as run:
                self.assertEqual(feed.measure("EIA"), (status, {}, expected, {}))
                run.assert_called_once()

    def test_no_error_payload_copied_or_false_key_verdict(self):
        for status, payload, reason in ((403, b"<!DOCTYPE html>", "gateway"),
                                        (403, b'{"code":"API_KEY_INVALID"}', "rejected"),
                                        (400, b"Bad request", None), (429, b"Wait", None)):
            error = HTTPError("https://example.invalid/redacted", status, "private", {},
                              BytesIO(payload + b" testing-private-value"))
            output = StringIO()
            with self.subTest(payload=payload), patch.dict(os.environ, {"EIA_API_KEY": "testing-private-value"}), \
                    patch.object(feed, "public", side_effect=error) as provider, redirect_stdout(output):
                actual, values, elapsed, issues = feed.measure("EIA")
                provider.assert_called_once()
                self.assertEqual((actual, values), (str(status), {}))
                self.assertIsInstance(elapsed, int)
                self.assertEqual(issues, {} if reason is None else {"EIA": reason})
                self.assertNotIn("private", output.getvalue())

    def test_interrupted_error_body_does_not_cancel_other_sources(self):
        class Interrupted(BytesIO):
            def read(self, limit):
                reads.append(limit)
                raise TimeoutError("private diagnostic")

        for status in (403, 429, 503):
            reads = []
            body = Interrupted(b"API_KEY_INVALID")
            error = HTTPError("https://example.invalid/private", status, "private", {}, body)
            observations = self.legacy["series"]

            def public(name, key):
                if name == "EIA":
                    raise error
                self.assertEqual(name, "BLS")
                return observations

            output = StringIO()
            with self.subTest(status=status), patch.dict(os.environ, {
                    "BLS_API_KEY": "local-test", "EIA_API_KEY": "local-test"}, clear=True), \
                    patch.object(feed, "public", side_effect=public) as probe, redirect_stdout(output):
                result = feed.refresh()
                self.assertEqual(result["sources"]["EIA"], str(status))
                self.assertEqual(result["sources"]["BLS"], "series")
                self.assertEqual(result["series"], observations)
                self.assertNotIn("issues", result)
                self.assertEqual(reads, [16384])
                self.assertTrue(body.closed)
                self.assertCountEqual([c.args[0] for c in probe.call_args_list], ["BLS","EIA"])
                self.assertNotIn("private", output.getvalue())
                self.assertNotIn("local-test", output.getvalue())
                self.assertNotIn("key rejected", output.getvalue())
                self.assertIn("rate limited" if status == 429 else "unspecified", output.getvalue())

    def test_unreadable_optional_evidence_and_broken_cleanup(self):
        class Broken(BytesIO):
            def read(self, limit):
                return None

            def close(self):
                super().close()
                raise OSError("private shutdown")

        body = Broken()
        failure = HTTPError("https://example.invalid/private", 503, "private", {}, body)
        output = StringIO()
        with patch.dict(os.environ, {"WTO_API_KEY":"local-test"}, clear=True), \
                patch.object(feed, "provider", side_effect=failure) as provider, redirect_stdout(output):
            status, values, elapsed, issues = feed.measure("WTO")
            self.assertEqual((status, values, issues), ("503", {}, {}))
            self.assertTrue(body.closed)
            self.assertNotIn("private", output.getvalue())
            provider.assert_called_once()

    def test_no_fake_times_or_unapproved_metadata(self):
        validate(self.legacy)
        validate(self.report)
        for bad in ([], None, {}, self.durations[:-1], self.durations + [None]):
            with self.subTest(value=bad), self.assertRaises(ValueError):
                validate({**self.report, "elapsed_ms": bad})
        for name, value in (("EIA", True), ("EIA", 0.5), ("EIA", "1"), ("BLS", -1),
                            ("WTO", 600001), ("GFW", 1), ("AISStream", 1), ("UK", 1)):
            edited = self.durations.copy()
            edited[sorted(self.status).index(name)] = value
            with self.subTest(name=name, value=value), self.assertRaises(ValueError):
                validate({**self.report, "elapsed_ms": edited})
        for issues in (None, [], {"EIA": []}, {"EIA":"body"}, {"other":"gateway"}, {"BLS":"rejected"}):
            with self.subTest(issues=issues), self.assertRaises(ValueError):
                validate({**self.report, "issues":issues})

    def test_small_binding_preserves_coverage_before_diagnostics(self):
        self.assertEqual(json.loads(feed.encode_report(self.report)), self.report)
        for limit, expected in ((self.legacy, self.legacy),
                                ({**self.legacy, "issues": self.report["issues"]},
                                 {**self.legacy, "issues": self.report["issues"]})):
            with patch.object(feed, "MAX_REPORT_SIZE", len(feed.encode_report(limit))):
                self.assertEqual(json.loads(feed.encode_report(self.report)), expected)
