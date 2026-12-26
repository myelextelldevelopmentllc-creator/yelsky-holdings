"""Compare the published statement check with the isolated Decimal FX ledger."""
import json
from decimal import Decimal, localcontext
from pathlib import Path
import shutil
import sqlite3
import subprocess
import unittest

from research.fx import convert_amount, migrate, record_rate_observation


ROOT = Path(__file__).resolve().parents[1]
KNOWN = "2026-12-26T07:27:29Z"
RECEIPTS = {
    "2024-12-31": ("0001213900-25-037643", "2025-04-30", "1.041", 677257, 705000, -24537),
    "2025-12-31": ("0001213900-26-050533", "2026-05-01", "1.174", 843515, 990404, 117390),
}


class StatementFxTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        migrate(self.db)
        self.query = dict(base_currency="EUR", quote_currency="USD", rate_kind="reference_fixing",
                          as_of_public="2026-12-24", as_of_known=KNOWN,
                          source="Ellomay Capital Ltd.", source_series_key="20-F:Note3:EUR:USD")
        self.ids = {}
        for fixing, (accession, filed, rate, *_) in RECEIPTS.items():
            root = f"https://www.sec.gov/Archives/edgar/data/946394/{accession.replace('-', '')}/"
            self.ids[fixing] = record_rate_observation(
                self.db, fixing_date=fixing, rate=rate, rate_kind="reference_fixing",
                base_currency="EUR", quote_currency="USD", source_rate_value=rate,
                source_base_currency="EUR", source_quote_currency="USD",
                first_known_at=KNOWN, retrieved_at=KNOWN, source=self.query["source"],
                source_series_key=self.query["source_series_key"], source_record_id=accession,
                revision_key=accession, evidence_url=root+"R9.htm",
                public_availability_precision="date", public_available_date=filed)

    def convert(self, fixing, amount, **changes):
        return convert_amount(self.db, fixing_date=fixing, amount=amount, **dict(self.query, **changes))

    def test_direct_scale_and_currency(self):
        for fixing, (accession, filed, rate, eur, usd, difference) in RECEIPTS.items():
            with localcontext() as context:
                context.prec = 4
                proof = self.convert(fixing, eur * 1000)
            self.assertEqual(Decimal(usd * 1000) - Decimal(proof["converted_amount"]), difference)
            self.assertEqual(proof["observation_id"], self.ids[fixing])
            self.assertEqual(proof["public_available_date"], filed)
            self.assertEqual(proof["revision_key"], accession)
            self.assertEqual(proof["rate"], rate)
            self.assertEqual(proof["rate_units"], "quote_per_base")
        self.assertEqual(self.convert("2025-12-31", "1234.56")["converted_amount"], "1449.37344")

    def test_date_only_filing_and_precise_local_cutoff(self):
        for day in ("2026-04-30", "2026-05-01T23:59:59.999999Z"):
            self.assertIsNone(self.convert("2025-12-31", 1, as_of_public=day))
        self.assertIsNotNone(self.convert("2025-12-31", 1, as_of_public="2026-05-01"))
        self.assertIsNone(self.convert("2025-12-31", 1, as_of_known="2026-12-26T07:27:28.999999Z"))
        self.assertIsNotNone(self.convert("2025-12-31", 1, as_of_known=KNOWN))
        self.assertIsNone(self.convert("2024-12-31", 1, as_of_public="2025-04-29"))

    def test_no_fill_inverse_or_other_rate_kinds(self):
        for day in ("2023-12-31", "2025-12-30", "2026-01-01"):
            self.assertIsNone(self.convert(day, 1))
        for overrides in [dict(base_currency="USD", quote_currency="EUR"), dict(quote_currency="JPY"),
                          dict(rate_kind="executable_quote"), dict(rate_kind="market_quote"),
                          dict(rate_kind="ppp"), dict(source="ECB")]:
            self.assertIsNone(self.convert("2025-12-31", 1, **overrides))

    @unittest.skipUnless(shutil.which("node"), "Node is required for statement reader parity")
    def test_all_statement_lines_match_decimal_without_persisting_data(self):
        js = """
const vm=require("node:vm"),fs=require("node:fs");
const source=fs.readFileSync("research/terminal.js", "utf8");
const read=';statementFxReview(statementFxCatalogue(),"2026-12-25","2026-12-24")';
process.stdout.write(JSON.stringify(vm.runInNewContext(source+read,{TextEncoder})));
"""
        rows = json.loads(subprocess.check_output(["node", "-e", js], cwd=ROOT, text=True, timeout=30))
        self.assertEqual({r["end"] for r in rows}, set(RECEIPTS))
        for r in rows:
            self.assertEqual(len(r["rows"]), 12)
            self.assertEqual(r["recorded"], KNOWN)
            for line in r["rows"]:
                proof = self.convert(r["end"], line["eur"] * 1000, as_of_public=r["through"])
                self.assertEqual(proof["source_record_id"], r["accession"])
                self.assertEqual(proof["evidence_url"], r["policy"])
                self.assertEqual(Decimal(proof["converted_amount"]), line["calculated"])
                self.assertEqual(line["usd"] * 1000 - line["calculated"], line["difference"])
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM fx_rate_observations").fetchone()[0], 2)
