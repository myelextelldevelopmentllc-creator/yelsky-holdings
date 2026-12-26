"""Reconcile reviewed public FX rates with the directed Decimal ledger."""

from datetime import date, datetime, timedelta
from decimal import Decimal, localcontext
from hashlib import sha256
import json
import sqlite3
import unittest
from unittest.mock import patch

from research import fx
from research import fx_publications as releases


class PublishedFX(unittest.TestCase):
    def test_cutoffs_and_raw_integrity(self):
        book = releases.published_fx_reference("2026-12-25")
        self.assertEqual(len(book), 15)
        self.assertEqual(book[0]["release"], "2026-12-21")
        self.assertEqual(book[0]["dates"], ["2026-12-14", "2026-12-15", "2026-12-16",
                                            "2026-12-17", "2026-12-18"])
        for i, edition in enumerate(book):
            day = date.fromisoformat(edition["release"])
            earlier = releases.published_fx_reference((day - timedelta(days=1)).isoformat())
            self.assertEqual(earlier, book[i+1:])
            self.assertNotIn(edition["link"], json.dumps(earlier))
            self.assertEqual(releases.published_fx_reference(day.isoformat()), book[i:])
        for day in ["2026-02-29", "20261220", "", None, "2026-12-21T12:00Z", True]:
            with self.assertRaises(ValueError):
                releases.published_fx_reference(day)
        raw = releases._BOOK.read_bytes()
        for before, after in [(b"1.0693", b"1.0694"), (b"1.0704", b"1.0705"), (b"161.6700", b"161.67"),
                              (b"20261221", b"20261222"), (b"2026-12-21", b"2026-12-20"),
                              (b'"AUD","EUR"', b'"AUD","CAD"'), (b"null", b'"1.0000"')]:
            changed = raw.replace(before, after, 1)
            self.assertNotEqual(changed, raw)
            with patch.object(releases, "_BOOK") as resource:
                resource.read_bytes.return_value = changed
                with self.assertRaisesRegex(ValueError, "reviewed"):
                    releases.published_fx_reference("2026-12-25")

    def test_all_original_h10_directions_dates_and_no_data(self):
        book = releases.published_fx_reference("2026-12-25")
        with releases.h10_ledger("2026-12-25") as (db, known):
            self.assertEqual(db.execute("SELECT count(*) FROM fx_rate_observations").fetchone()[0], 1541)
            self.assertEqual(db.execute("SELECT count(*) FROM fx_rate_retrievals").fetchone()[0], 1541)
            missing = []
            for issue in book:
                if issue["source"] != "H10":
                    continue
                payload = json.dumps(issue, sort_keys=True, separators=(",", ":")).encode()
                for code, *values in issue["rates"]:
                    source_base, source_quote = ((code, "USD") if code in {"AUD", "EUR", "NZD", "GBP"}
                                                 else ("USD", code))
                    for fixing, value in zip(issue["dates"], values, strict=True):
                        query = dict(base_currency=source_base, quote_currency=source_quote,
                                     fixing_date=fixing, as_of_public=issue["release"],
                                     as_of_known=known, rate_kind="reference_fixing")
                        row = fx.get_rate(db, **query)
                        inverse = dict(query, base_currency=source_quote, quote_currency=source_base)
                        self.assertIsNone(fx.get_rate(db, **inverse))
                        if value is None:
                            missing.append(fixing)
                            self.assertIsNone(row)
                            continue
                        self.assertEqual(row["source_rate_value"], value)
                        self.assertEqual(row["source"], releases.BOARD)
                        self.assertEqual(row["public_availability_precision"], "date")
                        self.assertIsNone(row["public_available_at"])
                        self.assertEqual(row["public_available_date"], issue["release"])
                        self.assertEqual(row["source_payload_sha256"], sha256(payload).hexdigest())
                        self.assertEqual(row["source_series_key"], "H10:"+source_quote+"_per_"+source_base)
                        self.assertEqual(row["source_record_id"], "H10:"+issue["release"]+":"+fixing+":"+code)
                        self.assertEqual(row["evidence_url"], issue["link"])
                        self.assertEqual(row["revision_key"], "H10:"+issue["release"]+":as-issued")
                        self.assertEqual(row["first_known_at"], known)
                        zone = "-04:00" if fixing < "2026-11-01" else "-05:00"
                        self.assertEqual(row["source_fixing_at"], fixing+"T12:00:00"+zone)
                        result = fx.convert_amount(db, amount="-0.000000000000002", **query)
                        self.assertEqual(Decimal(result["converted_amount"]), Decimal("-2e-15")*Decimal(value))
            self.assertEqual(len(missing), 69)
            self.assertEqual(set(missing), {"2026-10-12", "2026-11-11", "2026-11-26"})
        with self.assertRaises(sqlite3.ProgrammingError):
            db.execute("SELECT 1")

    def test_release_and_local_clocks_are_independent(self):
        with releases.h10_ledger("2026-12-25") as (db, known):
            query = dict(base_currency="EUR", quote_currency="USD", fixing_date="2026-12-18",
                         rate_kind="reference_fixing", as_of_public="2026-12-21", as_of_known=known)
            early = (datetime.fromisoformat(known)-timedelta(microseconds=1)).isoformat()
            for change in [dict(as_of_public="2026-12-20"), dict(as_of_public="2026-12-21T23:59:59Z"),
                           dict(as_of_known=early), dict(fixing_date="2026-12-19"), dict(quote_currency="JPY"),
                           dict(base_currency="USD", quote_currency="EUR"), dict(rate_kind="market_quote"),
                           dict(rate_kind="ppp"), dict(source="ECB")]:
                self.assertIsNone(fx.convert_amount(db, amount="234.5", **dict(query, **change)))
            row = fx.get_rate(db, **dict(query, as_of_public="2026-12-22T00:00:00Z"))
            self.assertEqual(row["source_rate_value"], "1.0693")
            self.assertEqual(row["fixing_at"], "2026-12-18T17:00:00+00:00")
            with localcontext() as context:
                context.prec = 3
                proof = fx.convert_amount(db, amount="-12345678901234567890.12345678", **query)
            self.assertEqual(proof["converted_amount"], "-13201234449090123444.909012334854")
            self.assertEqual(proof["first_retrieved_at"], known)
            self.assertEqual(proof["last_retrieved_at"], known)
            self.assertEqual(proof["observation_id"], row["observation_id"])
        with releases.h10_ledger("2026-12-20") as (earlier, known):
            self.assertEqual(earlier.execute("SELECT count(*) FROM fx_rate_observations").fetchone()[0], 1426)
            self.assertIsNone(fx.get_rate(earlier, **dict(query, as_of_known=known)))
