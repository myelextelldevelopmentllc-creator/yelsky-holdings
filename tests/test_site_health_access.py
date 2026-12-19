import contextlib
import io
import json
import os
import unittest
from datetime import datetime, timedelta, timezone
from email.message import Message
from unittest.mock import Mock, patch
from urllib.error import HTTPError, URLError
from urllib.request import Request

from scripts import site_health as health


class Response(io.BytesIO):
    def __init__(self, raw, url, status=200, mime="application/json"):
        super().__init__(raw)
        self.url, self.status = url, status
        self.headers = Message()
        self.headers["Content-Type"] = mime

    def getcode(self):
        return self.status

    def geturl(self):
        return self.url


class SiteHealthAccessTests(unittest.TestCase):
    def setUp(self):
        self.site = "https://example.invalid"
        self.url = self.site + "/refresh.json"
        self.now = datetime.now(timezone.utc)
        self.good = {"generated_at_utc": self.now.isoformat(), "snapshot_id": "fixture",
                     "screen_runs": {"quality": "fixture-run"}, "candidate_common": 1}

    def response(self, raw=None, **kwargs):
        return Response(raw if raw is not None else json.dumps(self.good).encode(),
                        kwargs.pop("url", self.url), **kwargs)

    def test_public_success_and_request_contract(self):
        opener = Mock()
        opener.open.return_value = self.response()
        self.assertEqual(health.validate_manifest(health.fetch_manifest(self.site, opener=opener),
                                                  self.now)["status"], "healthy")
        req = opener.open.call_args.args[0]
        self.assertEqual(req.full_url, self.url)
        self.assertEqual(req.get_header("Cache-control"), "no-cache")
        self.assertEqual(req.get_header("Accept"), "application/json")
        self.assertIsNone(req.get_header("Authorization"))
        self.assertEqual(opener.open.call_args.kwargs["timeout"], 30)

    def test_rejects_invalid_or_credential_bearing_urls_before_open(self):
        for url in ("http://example.invalid", "https://", "https://user:secret@example.invalid",
                    "https://example.invalid?token=secret", "https://example.invalid#",
                    "https://example.invalid:8080", "https://example.invalid\n"):
            opener = Mock()
            with self.subTest(url=url), self.assertRaises(ValueError):
                health.fetch_manifest(url, opener=opener)
            opener.open.assert_not_called()

    def test_redirect_handler_never_follows_and_response_origin_is_pinned(self):
        self.assertIsNone(health.NoRedirect().redirect_request(
            Request(self.url), None, 302, "redirect", {}, "https://login.invalid"))
        for kwargs in ({"url": "https://login.invalid"}, {"status": 403},
                       {"status": 302}, {"mime": "text/html"}):
            opener = Mock()
            opener.open.return_value = self.response(**kwargs)
            with self.subTest(kwargs=kwargs), self.assertRaises(ValueError):
                health.fetch_manifest(self.site, opener=opener)

    def test_real_default_opener_installs_redirect_denial(self):
        opener = Mock()
        opener.open.return_value = self.response()
        with patch.object(health, "build_opener", return_value=opener) as factory:
            health.fetch_manifest(self.site)
        self.assertIsInstance(factory.call_args.args[0], health.NoRedirect)

    def test_invalid_payloads_and_byte_limit(self):
        for payload in (b'{"a":1,"a":2}', b'{"a":NaN}', b'<html>Login</html>',
                        b'x' * (health.MAX_MANIFEST + 1)):
            opener = Mock()
            opener.open.return_value = self.response(payload)
            with self.subTest(length=len(payload)), self.assertRaises(ValueError):
                health.fetch_manifest(self.site, opener=opener)

    def test_freshness_and_types_fail_closed(self):
        for changes in ({"candidate_common": True}, {"candidate_common": "1"},
                        {"screen_runs": ["x"]}, {"screen_runs": {"quality": ""}},
                        {"snapshot_id": " "}, {"generated_at_utc": "2026-01-01"},
                        {"generated_at_utc": (self.now - timedelta(hours=3)).isoformat()},
                        {"generated_at_utc": (self.now + timedelta(minutes=5)).isoformat()}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                health.validate_manifest(dict(self.good, **changes), self.now)

    def test_denial_or_network_failure_never_healthy_or_leaks_url(self):
        for error in (HTTPError(self.url + "?secret=PRIVATE", 403, "denied", {}, None),
                      HTTPError(self.url, 302, "login", {}, None),
                      URLError("PRIVATE")):
            with patch.dict(os.environ, {"RESEARCH_SITE_URL": self.site}), \
                    patch.object(health, "fetch_manifest", side_effect=error), \
                    contextlib.redirect_stdout(io.StringIO()) as stdout, \
                    contextlib.redirect_stderr(io.StringIO()) as stderr:
                self.assertEqual(health.main(), 1)
            self.assertEqual(stdout.getvalue(), "")
            self.assertIn("not verified", stderr.getvalue())
            self.assertNotIn("PRIVATE", stderr.getvalue())

    def test_stale_status_exposes_only_normalized_time(self):
        expired = {"generated_at_utc": "2000-01-01T01:00:00+01:00", "snapshot_id": "PRIVATE"}
        with patch.dict(os.environ, {"RESEARCH_SITE_URL": self.site}), \
                patch.object(health, "fetch_manifest", return_value=expired), \
                contextlib.redirect_stderr(io.StringIO()) as stderr:
            self.assertEqual(health.main(), 1)
        self.assertIn("stale: generated 2000-01-01T00:00:00+00:00", stderr.getvalue())
        self.assertNotIn("PRIVATE", stderr.getvalue())
