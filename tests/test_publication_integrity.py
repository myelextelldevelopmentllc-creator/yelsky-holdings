"""Offline release gates for an SEC-only site and its separate WDI enrichment."""
import json
from datetime import datetime, timezone
from pathlib import Path
import tempfile
import unittest

from research.refresh import validate_site_assets
from scripts.site_health import validate_manifest


def receipt():
    return {
        "release_policy": "sec_issuers_v1", "source_commit": "1"*40, "build_commit": "2"*40,
        "as_of": "2026-12-26", "generated_at_utc": "2026-12-26T15:56:56+00:00",
        "retrieved_at": "2026-12-26T15:48:40+00:00", "snapshot_id": "a"*64,
        "ticker_map_sha256": "b"*64, "submissions_zip_sha256": "c"*64,
        "companyfacts_zip_sha256": "d"*64, "sec_issuers": 4464, "symbols": 5804,
        "latest": {"filings": "2026-12-23", "financial_facts": "2026-12-21"},
        "screen_runs": {"quality": "q", "growth": "g", "value": "v"},
        "screened_counts": {"quality": 771, "growth": 2060, "value": 0},
        "market_prices": None, "news_status": "unavailable",
    }


class PublicationIntegrity(unittest.TestCase):
    def test_fresh_render_cannot_hide_stale_or_inconsistent_sec_inputs(self):
        now = datetime(2026, 12, 26, 16, tzinfo=timezone.utc)
        good = receipt()
        self.assertEqual(validate_manifest(good, now)["sec_issuers"], 4464)
        for changes in ({"symbols": 4463}, {"sec_issuers": 2999}, {"symbols": True},
                        {"retrieved_at": "2026-12-26T15:57:00Z"}, {"retrieved_at": "2026-12-25T23:00:00Z"},
                        {"as_of": "2026-12-27"}, {"source_commit": "main"}, {"build_commit": ""},
                        {"companyfacts_zip_sha256": None}, {"snapshot_id": " " * 64},
                        {"market_prices": []}, {"news_status": "available"},
                        {"screened_counts": {"quality": 777, "growth": 200, "value": 1}},
                        {"screened_counts": {"quality": 777, "growth": 5805, "value": 0}},
                        {"screened_counts": {"quality": True, "growth": 200, "value": 0}},
                        {"screened_counts": {"quality": 777, "growth": 200}},
                        {"latest": dict(good["latest"], financial_facts="2026-12-20")},
                        {"latest": dict(good["latest"], filings="2026-12-26")},
                        {"latest": {"filings": "2026-12-23"}}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                validate_manifest(dict(good, **changes), now)

    def test_unsealed_sec_artifact_and_symbolic_links_are_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = Path(tmp)
            manifest = site / "refresh.json"
            manifest.write_text(json.dumps(receipt()))
            with self.assertRaises(ValueError):
                validate_site_assets(site)
            manifest.unlink()
            (site / "link").symlink_to(site / "missing")
            with self.assertRaises(ValueError):
                validate_site_assets(site)

    def test_every_name_and_byte_including_world_data_is_bound(self):
        from research.refresh import seal_publication
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "refresh.json").write_text(json.dumps(receipt()))
            for name in ("index.html", "index.csv", "_headers", "world-indicators.json"):
                (root / name).write_bytes(b"123")
            seal_publication(root)
            self.assertEqual(validate_site_assets(root)["file_count"], 5)
            for name in ("index.csv", "world-indicators.json", "index.html", "_headers"):
                asset = root / name
                asset.write_bytes(b"456")
                with self.subTest(name=name), self.assertRaises(ValueError):
                    validate_site_assets(root)
                asset.write_bytes(b"123")
            (root / "index.csv").rename(root / "other.csv")
            with self.assertRaises(ValueError):
                validate_site_assets(root)

    def test_never_seal_unexpected_cache_or_private_files(self):
        from research.refresh import seal_publication
        with tempfile.TemporaryDirectory() as tmp:
            site = Path(tmp)
            for name in ("index.html", "index.csv", "_headers", "world-indicators.json"):
                (site / name).write_bytes(b"123")
            (site / "refresh.json").write_text(json.dumps(receipt()))
            for name in ("private.sqlite3", "raw.json", ".env", "index-financials/backup.json"):
                file = site / name
                file.parent.mkdir(exist_ok=True)
                file.write_text("test")
                with self.subTest(name=name), self.assertRaises(ValueError):
                    seal_publication(site)
                file.unlink()
